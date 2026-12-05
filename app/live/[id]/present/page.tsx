'use client';

import Link from 'next/link';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import {
  Loader2,
  Play,
  Pause,
  Plus,
  Copy,
  X,
  FileUp,
  ChevronLeft,
  ChevronRight,
  Trash2,
  ListChecks,
  ClipboardList,
  Maximize,
  Users,
  BarChart3,
  Presentation,
  Activity,
  MousePointer2,
  ScanLine,
  Pencil,
  Eraser,
  Undo2,
  Redo2,
  Library,
  FileText,
  Check,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { useTranslation } from '@/lib/translations';
import type {
  LiveSessionOwnerState,
  LiveSessionStatus,
  LiveQuestion,
} from '@/lib/live-session';
import { deleteLiveDeck, listLiveDecks, uploadLiveDeck, type LiveDeck } from '@/lib/live-deck-storage';
import { DeleteConfirmation } from '@/components/ui/delete-confirmation';
import { annotationReducer, deckAnnotationReducer, EMPTY_INK, type AnnotationAction, type AnnotationState, type InkPoint, type InkStroke, type PresentationTool } from '@/lib/presentation-annotations';
import { PresentationControls } from '@/components/live/PresentationControls';
import { LectureRecordingPanel } from '@/components/live/LectureRecordingPanel';
import { DeckViewer } from '@/components/live/DeckViewer';
import { AnnotationLayer } from '@/components/live/AnnotationLayer';
import { readAnnotationCommand } from '@/lib/live-annotation-command';
import { useFastDeckPage } from '@/components/live/useFastDeckPage';
import { PresentationStage } from '@/components/live/PresentationStage';
import {
  REACTION_EMOJI,
  ReactionBurstOverlay,
  useReactionBursts,
} from '@/components/live/ReactionBurst';
import { useOnlinePresenceCount } from '@/components/live/usePresenceHeartbeat';
import {
  EditableSessionTitle,
  EndSessionButton,
  LiveHeader,
  LivePageState,
  SessionStatus,
} from '@/components/live/LiveSessionUI';
import type { Quiz, QuizQuestion } from '@/lib/quiz';
import type { PreparedPoll } from '@/lib/live-session';
import { PreparedPolls } from '@/components/live/PreparedPolls';
import { readPanelAction, type LivePanelAction, type LivePanelData } from '@/lib/live-panel-relay';

const REACTION_KINDS = ['applause', 'insight', 'resonate', 'pause'] as const;
const CONTROL_TOOLS = [
  { value: 'cursor', icon: MousePointer2 },
  { value: 'laser', icon: ScanLine },
  { value: 'pen', icon: Pencil },
  { value: 'eraser', icon: Eraser },
] as const;
const CONTROL_COLORS = ['#fb7185', '#facc15', '#38bdf8', '#ffffff'] as const;
// Idle (draft cleared, pointer hidden) always sends immediately - dropping
// that one would leave stale ink stuck on the projected display window.
const LIVE_SEND_THROTTLE_MS = 33;
const EMPTY_ANNOTATIONS: AnnotationState = {};

function formatDeckSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function sortQuestions(a: LiveQuestion, b: LiveQuestion): number {
  return b.upvotes - a.upvotes || a.createdAt.localeCompare(b.createdAt);
}

export default function PresenterPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { language } = useLanguage();
  const { t } = useTranslation(language);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'not-found' | 'error'
  >('loading');
  const [sessionData, setData] = useState<LiveSessionOwnerState | null>(null);
  const loadPageRef = useRef<() => Promise<void>>(async () => {});
  const navigation = useFastDeckPage(params.id, sessionData?.deckUrl, sessionData?.deckPage ?? 1, () => loadPageRef.current());
  const data = sessionData ? { ...sessionData, deckPage: navigation.page } : null;
  const previewPageRef = useRef(navigation.preview);
  previewPageRef.current = navigation.preview;
  useEffect(() => {
    if (navigation.error) toast({ title: language === 'zh-TW' ? '換頁同步失敗，請重試' : 'Could not save slide position. Retry.', variant: 'destructive' });
  }, [navigation.error, toast, language]);
  const [changingStatus, setChangingStatus] = useState(false);
  const statusChangePending = useRef(false);
  const [showComposer, setShowComposer] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [isOpeningPoll, setIsOpeningPoll] = useState(false);
  // Poll questions set up ahead of class. null: not available (still
  // loading, or the prepared-polls migration has not run yet).
  const [preparedPolls, setPreparedPolls] = useState<PreparedPoll[] | null>(null);
  const preparedRef = useRef<PreparedPoll[] | null>(null);
  // The list as last confirmed by the server, for rolling back a failed save.
  const confirmedPreparedRef = useRef<PreparedPoll[] | null>(null);
  // Saves replace the whole list, so they run one at a time, each applied to
  // the list as the previous one left it - two quick deletes can't undo each other.
  const preparedQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  // What the composer was opened for: launching now, preparing one, or
  // editing a prepared one (its id).
  const [composerMode, setComposerMode] = useState<'publish' | 'prepare'>('publish');
  const [editingPreparedId, setEditingPreparedId] = useState<string | null>(null);
  const [launchingPreparedId, setLaunchingPreparedId] = useState<string | null>(null);
  // The prepared poll the composer just saved (state updates land too late
  // for the launch that follows in the same submit).
  const editingPreparedIdAfterSave = useRef<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingDeck, setUploadingDeck] = useState(false);
  const [numDeckPages, setNumDeckPages] = useState(1);
  const [deckLoadError, setDeckLoadError] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [decks, setDecks] = useState<LiveDeck[] | null>(null);
  const [decksLoading, setDecksLoading] = useState(false);
  const [decksError, setDecksError] = useState('');
  const [deckToDelete, setDeckToDelete] = useState<LiveDeck | null>(null);
  const [deletingDeck, setDeletingDeck] = useState(false);

  const [questions, setQuestions] = useState<LiveQuestion[]>([]);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [recordingActive, setRecordingActive] = useState(false);
  // Broadcasts can be missed (this page opened after recording started in
  // another tab, or a connection drop), so the badge is also read from the
  // server on every (re)subscribe and rechecked while it shows.
  const loadRecordingActive = useCallback(async () => {
    try {
      const response = await fetch(`/api/live-recordings?sessionId=${params.id}`, { cache: 'no-store' });
      if (!response.ok) return;
      const list = await response.json();
      if (Array.isArray(list)) setRecordingActive(list.some((item: { active?: boolean }) => item.active === true));
    } catch {
      // Keep the last known state.
    }
  }, [params.id]);
  useEffect(() => {
    if (!recordingActive) return;
    const timer = setInterval(() => void loadRecordingActive(), 60_000);
    return () => clearInterval(timer);
  }, [recordingActive, loadRecordingActive]);

  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>(
    {},
  );
  // Wiping a class's Q&A or its difficulty feedback (e.g. before reusing the
  // session for the next class). Reaction counts are only ever held here, so
  // they go with the feedback.
  const [clearTarget, setClearTarget] = useState<'questions' | 'pulse' | null>(null);
  const [confirmRemovePoll, setConfirmRemovePoll] = useState(false);
  const [removingPoll, setRemovingPoll] = useState(false);
  const [clearing, setClearing] = useState(false);
  const { reactions, push: pushReaction } = useReactionBursts();
  const { onlineCount, registerPing } = useOnlinePresenceCount();

  const [showQuizPicker, setShowQuizPicker] = useState(false);
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null);
  const [quizzesLoading, setQuizzesLoading] = useState(false);
  const [quizPickerError, setQuizPickerError] = useState('');

  const [presenting, setPresenting] = useState(false);
  const presentRef = useRef<HTMLDivElement>(null);
  const presentationTriggerRef = useRef<HTMLElement | null>(null);
  // Tracks whether THIS presentation actually reached native fullscreen, so
  // the fullscreenchange handler below can tell "the user just exited
  // fullscreen" apart from "fullscreen was denied/unsupported and never
  // engaged" - both leave document.fullscreenElement falsy, but only the
  // former should close the overlay (see handleFullscreenChange).
  const wasFullscreenRef = useRef(false);

  // Dual-screen presenting: this page stays the presenter's own control
  // surface (Q&A moderation, poll picker, drawing input) while a second,
  // synchronized window (app/live/[id]/present/display) gets dragged onto a
  // projector/external display. The two windows sync over the same
  // realtime channel this page already subscribes to for polls/questions.
  const [dualDisplayOpen, setDualDisplayOpen] = useState(false);
  const displayWindowRef = useRef<Window | null>(null);
  const [controlTool, setControlTool] = useState<PresentationTool>('cursor');
  const [controlColor, setControlColor] = useState<string>(CONTROL_COLORS[0]);
  const [controlWidth] = useState(3);
  const [deckInk, dispatchDeckInk] = useReducer(deckAnnotationReducer, {});
  const controlInk = deckInk[data?.deckUrl ?? ''] ?? EMPTY_ANNOTATIONS;
  const dispatchControlInk = (action: AnnotationAction) => dispatchDeckInk({ deckUrl: data?.deckUrl ?? '', action });
  const lastLiveSendRef = useRef(0);
  const [displayConnected, setDisplayConnected] = useState(false);
  const inkChannelRef = useRef<BroadcastChannel | null>(null);
  const lastDisplayPing = useRef(0);
  // The projector window's Q&A and poll panel: what it shows, and what its
  // clicks do (both set further down, once the handlers exist).
  const panelDataRef = useRef<LivePanelData | null>(null);
  const panelActionRef = useRef<(action: LivePanelAction) => void>(() => {});

  const loadSequence = useRef(0);
  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const response = await fetch(`/api/live-sessions/${params.id}`, {
        cache: 'no-store',
      });
      if (sequence !== loadSequence.current) return;
      if (response.status === 401) {
        router.push('/login');
        return;
      }
      if (response.status === 404) {
        setStatus('not-found');
        return;
      }
      if (!response.ok) {
        setStatus('error');
        return;
      }
      const next = await response.json();
      if (sequence !== loadSequence.current) return;
      setData(next);
      setStatus('ready');
    } catch {
      if (sequence !== loadSequence.current) return;
      setStatus('error');
    }
  }, [params.id, router]);

  loadPageRef.current = load;

  const loadQuestions = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/live-sessions/${params.id}/questions`,
        { cache: 'no-store' },
      );
      if (!response.ok) return;
      setQuestions(await response.json());
    } catch {
      // Best-effort - the panel just stays empty until the next successful load or broadcast.
    }
  }, [params.id]);
  // Reloads rather than blanking: a question asked right after the clear can
  // arrive before the clear's own broadcast or response.
  const applyCleared = useCallback((cleared: { questions?: boolean; pulse?: boolean }) => {
    if (cleared.questions) void loadQuestions();
    if (cleared.pulse) { setReactionCounts({}); void load(); }
  }, [load, loadQuestions]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    if (!params.id) return;
    const client = supabase();
    const channel = client.channel(`live-session:${params.id}`);
    channel
      .on('broadcast', { event: 'poll:opened' }, ({ payload }) => {
        setData((previous) =>
          previous
            ? { ...previous, poll: payload as LiveSessionOwnerState['poll'] }
            : previous,
        );
      })
      .on('broadcast', { event: 'poll:removed' }, () => {
        setData((previous) => (previous ? { ...previous, poll: null } : previous));
      })
      .on('broadcast', { event: 'poll:tally' }, ({ payload }) => {
        setData((previous) => {
          if (
            !previous?.poll ||
            previous.poll.pollId !== (payload as { pollId: string }).pollId
          )
            return previous;
          return {
            ...previous,
            poll: {
              ...previous.poll,
              voteCounts: (payload as any).voteCounts,
              voteTotal: (payload as any).voteTotal,
            },
          };
        });
      })
      .on('broadcast', { event: 'pulse:update' }, ({ payload }) => {
        setData((previous) =>
          previous
            ? { ...previous, pulse: payload as LiveSessionOwnerState['pulse'] }
            : previous,
        );
      })
      // Deliberately NOT listening for 'session:status' here - the presenter
      // is the only one who ever changes it (via handleStatusChange's own
      // optimistic update), and each PATCH's broadcast is sent from an
      // independent ephemeral connection that can land back on this same
      // client at an arbitrary, out-of-order time. Re-applying it here would
      // let a stale broadcast from an earlier click stomp a newer one -
      // exactly the "flickers back to the previous button" bug this avoids.
      // The audience page still listens, since students have no other way
      // to learn the status changed.
      .on('broadcast', { event: 'question:new' }, ({ payload }) => {
        setQuestions((previous) =>
          [...previous, payload as LiveQuestion].sort(sortQuestions),
        );
      })
      .on('broadcast', { event: 'question:upvote' }, ({ payload }) => {
        const { questionId, upvotes } = payload as {
          questionId: string;
          upvotes: number;
        };
        setQuestions((previous) =>
          previous
            .map((item) =>
              item.id === questionId ? { ...item, upvotes } : item,
            )
            .sort(sortQuestions),
        );
      })
      .on('broadcast', { event: 'question:moderated' }, ({ payload }) => {
        const { questionId, visibility } = payload as {
          questionId: string;
          visibility: LiveQuestion['visibility'];
        };
        setQuestions((previous) =>
          previous.map((item) =>
            item.id === questionId ? { ...item, visibility } : item,
          ),
        );
      })
      .on('broadcast', { event: 'session:deleted' }, () => { void load(); })
      // A page turned from the projected window (e.g. a clicker focused on
      // it). The instant hint arrives over the local ink channel below; this
      // re-read is the backstop that makes the saved page authoritative.
      .on('broadcast', { event: 'deck:sync' }, () => { void load(); })
      // The fullscreen projection is what the room sees; it carries the same
      // "recording" badge as the students' pages.
      .on('broadcast', { event: 'recording:state' }, ({ payload }) => {
        setRecordingActive((payload as { active?: unknown }).active === true);
      })
      .on('broadcast', { event: 'activity:cleared' }, ({ payload }) => {
        applyCleared(payload as { questions?: boolean; pulse?: boolean });
      })
      .on('broadcast', { event: 'reaction:sent' }, ({ payload }) => {
        const { kind } = payload as { kind: string };
        setReactionCounts((previous) => ({
          ...previous,
          [kind]: (previous[kind] ?? 0) + 1,
        }));
        pushReaction(kind);
      })
      // Online count via broadcast heartbeats, not Supabase's native
      // Presence - see usePresenceHeartbeat.ts for why. The audience page
      // sends 'presence:ping' every few seconds; this just tallies them.
      .on('broadcast', { event: 'presence:ping' }, ({ payload }) => {
        registerPing((payload as { participantId: string }).participantId);
      })
      .on('broadcast', { event: 'presentation:changed' }, () => window.dispatchEvent(new Event('live:presentation-refresh')))
      .subscribe((state) => { if (state === 'SUBSCRIBED') { void load(); void loadQuestions(); void loadRecordingActive(); window.dispatchEvent(new Event('live:presentation-refresh')); } });
    return () => {
      void client.removeChannel(channel);
    };
  }, [params.id, pushReaction, registerPing, load, loadQuestions, loadRecordingActive, applyCleared]);

  // Drawing stays on this browser's origin, never on the public student channel.
  // A refreshed display asks for the current ink; periodic replay repairs missed messages.
  const inkSnapshotRef = useRef({ page: data?.deckPage, deckUrl: data?.deckUrl, strokes: [] as InkStroke[], history: EMPTY_INK });
  useEffect(() => {
    inkSnapshotRef.current = { page: data?.deckPage, deckUrl: data?.deckUrl, strokes: (controlInk[data?.deckPage ?? 1] ?? EMPTY_INK).strokes, history: controlInk[data?.deckPage ?? 1] ?? EMPTY_INK };
    inkChannelRef.current?.postMessage({ type: 'ink', ...inkSnapshotRef.current });
  }, [controlInk, data?.deckPage, data?.deckUrl]);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(`live-ink:${params.id}`);
    inkChannelRef.current = channel;
    channel.onmessage = ({ data: message }) => {
      if (message?.type === 'annotation-action') {
        const current = inkSnapshotRef.current;
        const action = readAnnotationCommand(message, current);
        if (action) {
          const history = annotationReducer({ [action.page]: current.history }, action)[action.page];
          inkSnapshotRef.current = { ...current, history, strokes: history.strokes };
          dispatchDeckInk({ deckUrl: current.deckUrl ?? '', action });
        }
        channel.postMessage({ type: 'ink', ...inkSnapshotRef.current });
      }
      if (message?.type === 'deck-preview' && typeof message.deckUrl === 'string' && Number.isInteger(message.page)) {
        previewPageRef.current(message.deckUrl, message.page);
      }
      if (message?.type === 'ready') {
        lastDisplayPing.current = Date.now();
        setDisplayConnected(true);
        channel.postMessage({ type: 'ink', ...inkSnapshotRef.current });
      }
      // A projector window without the panel's data (just opened or
      // reloaded) asks for it; after that, changes are pushed as they happen.
      if (message?.type === 'panel-request' && panelDataRef.current) {
        channel.postMessage({ type: 'panel', data: panelDataRef.current });
      }
      const panelAction = readPanelAction(message);
      if (panelAction) panelActionRef.current(panelAction);
    };
    const timer = setInterval(() => setDisplayConnected(Date.now() - lastDisplayPing.current < 6000), 2000);
    return () => { clearInterval(timer); channel.close(); inkChannelRef.current = null; };
  }, [params.id]);

  // Detects the presenter closing the projected window directly (not via
  // the "stop dual-screen" button) so the control-side toolbar disappears too.
  useEffect(() => {
    if (!dualDisplayOpen) return;
    const interval = setInterval(() => {
      if (!displayWindowRef.current || displayWindowRef.current.closed) {
        displayWindowRef.current = null;
        setDualDisplayOpen(false);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [dualDisplayOpen]);

  const openDisplayWindow = () => {
    const win = window.open(
      `/live/${params.id}/present/display`,
      `live-display-${params.id}`,
      'popup',
    );
    if (!win) {
      toast({
        title: t('error'),
        description: t('live_dual_screen_popup_blocked'),
        variant: 'destructive',
      });
      return;
    }
    displayWindowRef.current = win;
    setDualDisplayOpen(true);
  };

  const closeDisplayWindow = () => {
    displayWindowRef.current?.close();
    displayWindowRef.current = null;
    setDualDisplayOpen(false);
  };

  const broadcastLiveChange = useCallback(
    (live: { draft: InkPoint[]; pointer: InkPoint | null }) => {
      const now = Date.now();
      const isIdle = live.draft.length === 0 && live.pointer === null;
      if (!isIdle && now - lastLiveSendRef.current < LIVE_SEND_THROTTLE_MS) return;
      lastLiveSendRef.current = now;
      inkChannelRef.current?.postMessage({
        type: 'live', page: data?.deckPage, deckUrl: data?.deckUrl,
        payload: { tool: controlTool, color: controlColor, width: controlWidth, ...live },
      });
    },
    [controlTool, controlColor, controlWidth, data?.deckPage, data?.deckUrl],
  );

  // Shared by the composer Dialog (outside fullscreen) and the projection
  // panel's own inline composer (inside PresentationStage) - each keeps its
  // own draft-field state, but both open the poll the same way.
  const openPoll = async (pollQuestion: string, pollOptions: string[]): Promise<boolean> => {
    try {
      const response = await fetch(`/api/live-sessions/${params.id}/polls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: pollQuestion, options: pollOptions }),
      });
      if (!response.ok) throw new Error();
      const poll = await response.json();
      setData((previous) => (previous ? { ...previous, poll } : previous));
      window.dispatchEvent(new Event('live:presentation-refresh'));
      return true;
    } catch {
      toast({
        title: t('error'),
        description: t('error_opening_poll'),
        variant: 'destructive',
      });
      return false;
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/live-sessions/${params.id}/prepared-polls`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (cancelled) return;
        const polls = Array.isArray(body?.polls) ? body.polls : null;
        preparedRef.current = polls;
        confirmedPreparedRef.current = polls;
        setPreparedPolls(polls);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [params.id]);

  // Shown as soon as it runs; a failed save goes back to the server's list.
  const savePrepared = (update: (current: PreparedPoll[]) => PreparedPoll[]): Promise<boolean> => {
    const show = (polls: PreparedPoll[] | null) => { preparedRef.current = polls; setPreparedPolls(polls); };
    const run = async () => {
      const next = update(preparedRef.current ?? []);
      show(next);
      try {
        const response = await fetch(`/api/live-sessions/${params.id}/prepared-polls`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ polls: next }),
        });
        if (!response.ok) throw new Error();
        const body = await response.json();
        confirmedPreparedRef.current = body.polls;
        if (preparedRef.current === next) show(body.polls);
        return true;
      } catch {
        show(confirmedPreparedRef.current);
        toast({ title: t('error'), description: t('live_prepared_failed'), variant: 'destructive' });
        return false;
      }
    };
    const queued = preparedQueueRef.current.then(run, run);
    preparedQueueRef.current = queued;
    return queued;
  };

  const openComposer = (mode: 'publish' | 'prepare', poll?: PreparedPoll) => {
    // Reopening the same kind of empty composer keeps its unsent draft;
    // anything else starts from the poll being edited, or blank.
    const keepDraft = !poll && !editingPreparedId && mode === composerMode;
    setComposerMode(mode);
    setEditingPreparedId(poll?.id ?? null);
    if (!keepDraft) {
      setQuestion(poll?.question ?? '');
      setOptions(poll ? [...poll.options] : ['', '']);
    }
    setShowComposer(true);
  };

  const launchPrepared = async (poll: PreparedPoll) => {
    if (launchingPreparedId) return;
    setLaunchingPreparedId(poll.id);
    const ok = await openPoll(poll.question, poll.options);
    setLaunchingPreparedId(null);
    if (ok && !poll.used) {
      void savePrepared((current) => current.map((item) => (item.id === poll.id ? { ...item, used: true } : item)));
    }
  };

  const deletePrepared = (poll: PreparedPoll) => {
    void savePrepared((current) => current.filter((item) => item.id !== poll.id));
  };

  // 'publish' opens it now; 'save' keeps it as a prepared poll; 'both' does both.
  const submitComposer = async (action: 'publish' | 'save' | 'both') => {
    const cleanOptions = options.map((option) => option.trim()).filter(Boolean);
    const cleanQuestion = question.trim();
    if (!cleanQuestion || cleanOptions.length < 2 || isOpeningPoll) return;
    setIsOpeningPoll(true);
    let ok = true;
    editingPreparedIdAfterSave.current = null;
    if (action !== 'publish') {
      const id = editingPreparedId ?? crypto.randomUUID();
      ok = await savePrepared((current) => {
        const existing = current.find((item) => item.id === id);
        const entry: PreparedPoll = {
          id, question: cleanQuestion, options: cleanOptions,
          ...(existing?.used ? { used: true } : {}),
        };
        return existing ? current.map((item) => (item.id === id ? entry : item)) : [...current, entry];
      });
      // Saved: if launching it then fails, a retry updates this same poll
      // instead of adding a copy.
      if (ok) { setEditingPreparedId(id); editingPreparedIdAfterSave.current = id; }
    }
    if (ok && action !== 'save') ok = await openPoll(cleanQuestion, cleanOptions);
    // Marked launched only once students actually got it.
    if (ok && action === 'both' && editingPreparedIdAfterSave.current) {
      const launchedId = editingPreparedIdAfterSave.current;
      void savePrepared((current) => current.map((item) => (item.id === launchedId ? { ...item, used: true } : item)));
    }
    setIsOpeningPoll(false);
    if (ok) {
      setShowComposer(false);
      setEditingPreparedId(null);
      setQuestion('');
      setOptions(['', '']);
    }
  };
  const composerPrimary: 'publish' | 'save' = editingPreparedId || composerMode === 'prepare' ? 'save' : 'publish';

  const handleOpenPoll = (event: React.FormEvent) => {
    event.preventDefault();
    void submitComposer(composerPrimary);
  };

  const handleStatusChange = async (next: LiveSessionStatus, shareDeck?: boolean) => {
    if (!data || data.status === next || statusChangePending.current) return;
    statusChangePending.current = true;
    setChangingStatus(true);
    // Optimistic: flip the button state on click, like Slido does, instead
    // of waiting on the round trip - roll back only if the write fails.
    const previousStatus = data.status;
    setData((previous) =>
      previous ? { ...previous, status: next } : previous,
    );
    try {
      const response = await fetch(`/api/live-sessions/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shareDeck === undefined ? { status: next } : { status: next, shareDeck }),
      });
      if (!response.ok) throw new Error();
      window.dispatchEvent(new Event('live:presentation-refresh'));
    } catch {
      setData((previous) =>
        previous ? { ...previous, status: previousStatus } : previous,
      );
      toast({
        title: t('error'),
        description: t('error_updating_session'),
        variant: 'destructive',
      });
    } finally {
      statusChangePending.current = false;
      setChangingStatus(false);
    }
  };

  const copyJoinLink = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/live/${data.joinCode}`,
      );
      toast({ title: t('link_copied') });
    } catch {
      toast({
        title: t('error'),
        description: t('live_copy_error'),
        variant: 'destructive',
      });
    }
  };

  const handleDeckFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploadingDeck) return;
    setUploadingDeck(true);
    let uploadedUrl: string | null = null;
    let deckClient: ReturnType<typeof supabase> | null = null;
    try {
      const client = supabase();
      deckClient = client;
      const {
        data: { user },
        error: userError,
      } = await client.auth.getUser();
      if (userError || !user) throw new Error('DECK_AUTH');
      const url = await uploadLiveDeck(client, user.id, file);
      uploadedUrl = url;
      const response = await fetch(`/api/live-sessions/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deckUrl: url, deckPage: 1 }),
      });
      if (!response.ok) throw new Error('DECK_SAVE');
      uploadedUrl = null;
      setDecks(null);
      setNumDeckPages(1);
      setDeckLoadError(false);
      setData((previous) =>
        previous ? { ...previous, deckUrl: url, deckPage: 1 } : previous,
      );
    } catch (error) {
      // Upload and session PATCH are separate operations. Roll back a newly
      // uploaded object when the session could not persist its URL, otherwise
      // every transient API failure leaves an unreachable Storage object.
      if (uploadedUrl && deckClient) {
        await deleteLiveDeck(deckClient, uploadedUrl).catch((cleanupError) => {
          console.error('orphaned live deck cleanup failed:', cleanupError);
        });
      }
      const code = error instanceof Error ? error.message : '';
      const key =
        code === 'DECK_TYPE'
          ? 'error_deck_type'
          : code === 'DECK_SIZE'
            ? 'error_deck_size'
            : code === 'DECK_STORAGE_NOT_READY'
              ? 'error_deck_storage_not_ready'
              : 'error_deck_upload';
      toast({ title: t('error'), description: t(key), variant: 'destructive' });
    } finally {
      setUploadingDeck(false);
    }
  };

  const handleDeckRemove = async () => {
    if (uploadingDeck) return;
    setUploadingDeck(true);
    try {
      const response = await fetch(`/api/live-sessions/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deckUrl: null, deckPage: 1 }),
      });
      if (!response.ok) throw new Error();
      setData((previous) =>
        previous ? { ...previous, deckUrl: null, deckPage: 1 } : previous,
      );
    } catch {
      toast({
        title: t('error'),
        description: t('error_deck_upload'),
        variant: 'destructive',
      });
    } finally {
      setUploadingDeck(false);
    }
  };

  const loadDecks = async () => {
    setDecksLoading(true);
    setDecksError('');
    try {
      const client = supabase();
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user) throw new Error('DECK_AUTH');
      setDecks(await listLiveDecks(client, user.id));
    } catch (error) {
      setDecksError(t(error instanceof Error && error.message === 'DECK_STORAGE_NOT_READY' ? 'error_deck_storage_not_ready' : 'live_deck_library_error'));
    } finally {
      setDecksLoading(false);
    }
  };

  const openLibrary = () => {
    setShowLibrary(true);
    void loadDecks();
  };

  const pickLibraryDeck = async (deck: LiveDeck) => {
    if (uploadingDeck) return;
    if (deck.url === data?.deckUrl) { setShowLibrary(false); return; }
    setUploadingDeck(true);
    try {
      const response = await fetch(`/api/live-sessions/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deckUrl: deck.url, deckPage: 1 }),
      });
      if (!response.ok) throw new Error();
      setNumDeckPages(1);
      setDeckLoadError(false);
      setData((previous) => (previous ? { ...previous, deckUrl: deck.url, deckPage: 1 } : previous));
      setShowLibrary(false);
    } catch {
      toast({ title: t('error'), description: t('error_deck_upload'), variant: 'destructive' });
    } finally {
      setUploadingDeck(false);
    }
  };

  const confirmDeleteDeck = async () => {
    if (!deckToDelete || deletingDeck) return;
    setDeletingDeck(true);
    try {
      const response = await fetch('/api/live-decks', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: deckToDelete.path }),
      });
      if (!response.ok) throw new Error();
      const removed = deckToDelete;
      setDecks((previous) => previous?.filter((deck) => deck.path !== removed.path) ?? previous);
      if (removed.url === data?.deckUrl) {
        setData((previous) => (previous ? { ...previous, deckUrl: null, deckPage: 1 } : previous));
      }
      setDeckToDelete(null);
    } catch {
      toast({ title: t('error'), description: t('live_deck_library_delete_error'), variant: 'destructive' });
    } finally {
      setDeletingDeck(false);
    }
  };

  const changeDeckPage = async (nextPage: number) => {
    if (!data?.deckUrl || uploadingDeck) return;
    const clamped = Math.min(Math.max(1, nextPage), numDeckPages);
    if (clamped === data.deckPage) return;
    inkChannelRef.current?.postMessage({ type: 'deck-preview', deckUrl: data.deckUrl, page: clamped });
    navigation.navigate(clamped);
  };

  const enterPresentation = async () => {
    if (!data?.deckUrl) return;
    presentationTriggerRef.current = document.activeElement as HTMLElement | null;
    wasFullscreenRef.current = false;
    // Mount the dialog before requesting fullscreen, while user activation is still valid.
    flushSync(() => setPresenting(true));
    try {
      await (presentRef.current ?? document.documentElement).requestFullscreen?.();
      wasFullscreenRef.current = !!document.fullscreenElement;
    } catch {
      // Fullscreen can be denied or unsupported (e.g. some mobile browsers) -
      // the fixed-position overlay below still gives the full-bleed view
      // either way, it just won't hide the browser chrome too. Left
      // wasFullscreenRef false so handleFullscreenChange doesn't mistake
      // this for an exit and close the overlay out from under it.
    }
  };

  const exitPresentation = () => {
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    wasFullscreenRef.current = false;
    setPresenting(false);
    requestAnimationFrame(() => presentationTriggerRef.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (document.fullscreenElement) {
        wasFullscreenRef.current = true;
        return;
      }
      // document.fullscreenElement is also falsy when a request was simply
      // denied/unsupported and fullscreen was never engaged - only treat
      // this as an exit (and close the overlay) if we know we were
      // actually in fullscreen a moment ago.
      if (!wasFullscreenRef.current) return;
      wasFullscreenRef.current = false;
      setPresenting(false);
      requestAnimationFrame(() => presentationTriggerRef.current?.focus({ preventScroll: true }));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const removePoll = async () => {
    if (removingPoll) return;
    setRemovingPoll(true);
    try {
      const response = await fetch(`/api/live-sessions/${params.id}/polls`, { method: 'DELETE' });
      if (!response.ok) throw new Error();
      setData((previous) => (previous ? { ...previous, poll: null } : previous));
      window.dispatchEvent(new Event('live:presentation-refresh'));
      setConfirmRemovePoll(false);
    } catch {
      toast({ title: t('error'), description: t('live_poll_remove_failed'), variant: 'destructive' });
    } finally {
      setRemovingPoll(false);
    }
  };

  const confirmClear = async () => {
    if (!clearTarget || clearing) return;
    setClearing(true);
    try {
      const response = await fetch(`/api/live-sessions/${params.id}/activity?scope=${clearTarget}`, { method: 'DELETE' });
      if (!response.ok) throw new Error();
      applyCleared({ [clearTarget]: true });
      window.dispatchEvent(new Event('live:presentation-refresh'));
      setClearTarget(null);
    } catch {
      toast({ title: t('error'), description: t('live_clear_failed'), variant: 'destructive' });
    } finally {
      setClearing(false);
    }
  };

  // Optimistic: the new name shows at once, and goes back if the save fails.
  const renameSession = async (title: string): Promise<boolean> => {
    const previous = data?.title;
    setData((current) => (current ? { ...current, title } : current));
    try {
      const response = await fetch(`/api/live-sessions/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (!response.ok) throw new Error();
      window.dispatchEvent(new Event('live:presentation-refresh'));
      return true;
    } catch {
      if (previous !== undefined) setData((current) => (current ? { ...current, title: previous } : current));
      toast({ title: t('error'), description: t('error_updating_session'), variant: 'destructive' });
      return false;
    }
  };

  const handleModerate = async (item: LiveQuestion) => {
    if (moderatingId) return;
    const nextVisibility =
      item.visibility === 'public' ? 'author_only' : 'public';
    setModeratingId(item.id);
    try {
      const response = await fetch(
        `/api/live-sessions/${params.id}/questions/${item.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ visibility: nextVisibility }),
        },
      );
      if (!response.ok) throw new Error();
      setQuestions((previous) =>
        previous.map((entry) =>
          entry.id === item.id
            ? { ...entry, visibility: nextVisibility }
            : entry,
        ),
      );
    } catch {
      toast({
        title: t('error'),
        description: t('error_updating_session'),
        variant: 'destructive',
      });
    } finally {
      setModeratingId(null);
    }
  };

  // Shared by the modal quiz picker (outside fullscreen) and the
  // projection panel's own poll tab, which auto-triggers this the first
  // time it's viewed so the list is ready without an extra tap.
  const loadQuizzesOnce = async () => {
    if (quizzes !== null || quizzesLoading) return;
    setQuizzesLoading(true);
    setQuizPickerError('');
    try {
      const response = await fetch('/api/quizzes', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      setQuizzes(await response.json());
    } catch {
      setQuizPickerError(t('error_loading_quizzes'));
    } finally {
      setQuizzesLoading(false);
    }
  };

  const openQuizPicker = async () => {
    setShowQuizPicker(true);
    await loadQuizzesOnce();
  };

  const pickQuizQuestion = (picked: QuizQuestion) => {
    setComposerMode('publish');
    setEditingPreparedId(null);
    setQuestion(picked.questionText);
    setOptions(picked.options.slice(0, 6).map((option) => option.text));
    setShowQuizPicker(false);
    setShowComposer(true);
  };

  // The projection panel launches a poll straight from a saved question -
  // no intermediate review step, since the presenter is already mid-lecture
  // and the modal composer above sits at a lower z-index than the
  // fullscreen stage (it would render behind it, not on top).
  const pickQuizQuestionInPanel = (picked: QuizQuestion) => {
    void openPoll(picked.questionText, picked.options.slice(0, 6).map((option) => option.text));
  };

  // The projector window's panel works on the same data and handlers as
  // the one on this page.
  panelActionRef.current = (action) => {
    if (action.action === 'moderate') {
      const item = questions.find((entry) => entry.id === action.questionId);
      if (item) void handleModerate(item);
    } else if (action.action === 'launch-prepared') {
      const prepared = preparedPolls?.find((entry) => entry.id === action.pollId);
      if (prepared) void launchPrepared(prepared);
    } else if (action.action === 'load-quizzes') {
      void loadQuizzesOnce();
    } else {
      const picked = quizzes?.[action.quizIndex]?.questions[action.questionIndex];
      if (picked) pickQuizQuestionInPanel(picked);
    }
  };
  const panelPoll = data?.poll ?? null;
  useEffect(() => {
    const panelData: LivePanelData = {
      poll: panelPoll, questions, moderatingId, preparedPolls, quizzes, quizzesLoading, quizPickerError,
    };
    panelDataRef.current = panelData;
    inkChannelRef.current?.postMessage({ type: 'panel', data: panelData });
  }, [panelPoll, questions, moderatingId, preparedPolls, quizzes, quizzesLoading, quizPickerError]);

  if (status === 'loading') {
    return <LivePageState presenter loading message={t('live_loading')} />;
  }
  if (status === 'not-found' || status === 'error') {
    return (
      <LivePageState
        presenter
        message={t(
          status === 'not-found'
            ? 'live_session_not_found'
            : 'live_session_error',
        )}
      >
        <Button variant="outline" onClick={() => void load()}>
          {t('try_again')}
        </Button>
      </LivePageState>
    );
  }
  if (!data) return null;

  const pulseAvg = data.pulse.pulseAverage;
  const pulsePercent = pulseAvg === null ? 50 : ((pulseAvg - 1) / 4) * 100;
  const visibleQuestions = [...questions].sort(sortQuestions);
  const controlHistory = controlInk[data.deckPage] ?? EMPTY_INK;

  return (
    <div className="min-h-screen bg-background">
      <LiveHeader presenter />
      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-8">
        <PresentationControls
          sessionId={params.id}
          questions={visibleQuestions}
          connected={displayConnected}
          onOpen={openDisplayWindow}
          displayOpen={dualDisplayOpen}
          onClose={closeDisplayWindow}
          moderatingId={moderatingId}
          onModerate={(item) => void handleModerate(item)}
          localDeck={{ url: data.deckUrl, page: data.deckPage }}
          onClearQuestions={() => setClearTarget('questions')}
          header={
            <>
              <div className="min-w-0 flex-1 basis-56">
                <EditableSessionTitle title={data.title} onSave={renameSession} />
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <SessionStatus status={data.status} />
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Users className="h-4 w-4" />
                    {t('live_online_count', { count: onlineCount })}
                  </span>
                </div>
              </div>
              <div className="flex h-10 items-center gap-1 rounded-lg border bg-muted/40 pl-3 pr-1">
                <span className="sr-only">{t('live_share_title')}</span>
                <span className="font-mono text-base font-semibold tracking-[0.18em]">{data.joinCode}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2"
                  aria-label={t('live_copy_link')}
                  title={t('live_copy_link')}
                  onClick={() => void copyJoinLink()}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <Button asChild variant="outline" className="h-10 px-3">
                <Link href={`/live/sessions/${params.id}/surveys`} target="_blank" rel="noopener">
                  <ClipboardList className="mr-2 h-4 w-4" aria-hidden="true" />
                  {language === 'zh-TW' ? '課堂問卷' : 'Surveys'}
                </Link>
              </Button>
              <LectureRecordingPanel
                sessionId={params.id}
                sessionTitle={data.title}
                deckUrl={data.deckUrl}
                deckPage={data.deckPage}
              />
              <div className="flex items-center gap-1">
                <Button
                  className="h-10 px-3"
                  variant={data.status === 'open' ? 'outline' : 'default'}
                  disabled={changingStatus}
                  onClick={() =>
                    void handleStatusChange(
                      data.status === 'open' ? 'paused' : 'open',
                    )
                  }
                >
                  {changingStatus ? (
                    <Loader2 className="h-4 w-4 animate-spin sm:mr-2" />
                  ) : data.status === 'open' ? (
                    <Pause className="h-4 w-4 sm:mr-2" />
                  ) : (
                    <Play className="h-4 w-4 sm:mr-2" />
                  )}
                  <span className={data.status === 'open' ? 'sr-only sm:not-sr-only' : undefined}>
                    {t(
                      data.status === 'open'
                        ? 'live_action_paused'
                        : data.status === 'paused'
                          ? 'live_resume'
                          : 'live_reopen',
                    )}
                  </span>
                </Button>
                {data.status !== 'closed' && (
                  <EndSessionButton
                    compact
                    disabled={changingStatus}
                    offerDeckShare={Boolean(data.deckUrl)}
                    onConfirm={({ shareDeck }) => void handleStatusChange('closed', shareDeck)}
                  />
                )}
              </div>
            </>
          }
          pollVotes={data.poll ? data.poll.voteTotal : null}
          notice={
            data.status !== 'open' && (
              <p
                role="status"
                className="rounded-xl border bg-muted/50 px-4 py-3 text-sm leading-6 text-muted-foreground"
              >
                {t(
                  data.status === 'paused'
                    ? 'live_paused_hint'
                    : 'live_closed_hint',
                )}
              </p>
            )
          }
          stage={
            <Card className="min-w-0">
              <CardContent className="p-4 sm:p-5 md:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Presentation className="h-4 w-4 text-muted-foreground" />
                    {t('live_deck_title')}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={(event) => void handleDeckFileChange(event)}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9"
                      disabled={uploadingDeck}
                      onClick={openLibrary}
                    >
                      <Library className="mr-1.5 h-3.5 w-3.5" />
                      {t('live_deck_library')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9"
                      disabled={uploadingDeck}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploadingDeck ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileUp className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {t(data.deckUrl ? 'live_deck_replace' : 'live_deck_upload')}
                    </Button>
                    {data.deckUrl && !deckLoadError && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-9"
                        onClick={() => void enterPresentation()}
                      >
                        <Maximize className="mr-1.5 h-3.5 w-3.5" />
                        {t('live_present_fullscreen')}
                      </Button>
                    )}
                    {data.deckUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-9 w-9 p-0 text-muted-foreground"
                        aria-label={t('live_deck_remove')}
                        title={t('live_deck_remove')}
                        disabled={uploadingDeck}
                        onClick={() => void handleDeckRemove()}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
                {data.deckUrl ? (
                  deckLoadError ? (
                    <div className="space-y-1 py-8 text-center">
                      <p className="text-sm text-muted-foreground">
                        {t('live_deck_load_error')}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-xl border bg-slate-950/[0.04]">
                        <DeckViewer
                          url={data.deckUrl}
                          page={data.deckPage}
                          className="aspect-video w-full lg:aspect-auto lg:h-[52vh] lg:min-h-[320px]"
                          onNumPages={setNumDeckPages}
                          onError={() => setDeckLoadError(true)}
                          overlay={
                            dualDisplayOpen ? (
                              <AnnotationLayer
                                strokes={controlHistory.strokes}
                                tool={controlTool}
                                color={controlColor}
                                width={controlWidth}
                                label={t('live_ink_surface')}
                                onCommit={(strokes) =>
                                  dispatchControlInk({ type: 'commit', page: data.deckPage, strokes })
                                }
                                onDrawingChange={() => {}}
                                onLiveChange={broadcastLiveChange}
                              />
                            ) : undefined
                          }
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1 rounded-lg border bg-background p-0.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-9 w-9 p-0"
                            aria-label={t('live_deck_prev')}
                            disabled={data.deckPage <= 1}
                            onClick={() => void changeDeckPage(data.deckPage - 1)}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <span className="min-w-[5.5rem] text-center font-mono text-xs tabular-nums text-muted-foreground">
                            {t('live_deck_page_of', {
                              current: data.deckPage,
                              total: numDeckPages,
                            })}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-9 w-9 p-0"
                            aria-label={t('live_deck_next')}
                            disabled={data.deckPage >= numDeckPages}
                            onClick={() => void changeDeckPage(data.deckPage + 1)}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                        {dualDisplayOpen && (
                          <div className="flex flex-1 flex-wrap items-center gap-1 rounded-lg border bg-muted/30 p-0.5">
                            {CONTROL_TOOLS.map(({ value, icon: Icon }) => (
                              <Button
                                key={value}
                                type="button"
                                size="sm"
                                variant={controlTool === value ? 'secondary' : 'ghost'}
                                className="h-9 w-9 p-0"
                                aria-label={t(`live_tool_${value}`)}
                                aria-pressed={controlTool === value}
                                onClick={() => setControlTool(value)}
                              >
                                <Icon className="h-4 w-4" />
                              </Button>
                            ))}
                            <span className="mx-1 h-6 w-px bg-border" />
                            {CONTROL_COLORS.map((value) => (
                              <button
                                key={value}
                                type="button"
                                aria-label={value}
                                aria-pressed={controlColor === value}
                                className={`flex h-9 w-9 items-center justify-center rounded-md ${controlColor === value ? 'ring-2 ring-ring' : ''}`}
                                onClick={() => {
                                  setControlColor(value);
                                  setControlTool('pen');
                                }}
                              >
                                <span
                                  className="h-5 w-5 rounded-full border border-black/10"
                                  style={{ background: value }}
                                />
                              </button>
                            ))}
                            <span className="mx-1 h-6 w-px bg-border" />
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-9 w-9 p-0"
                              aria-label={t('live_ink_undo')}
                              disabled={!controlHistory.past.length}
                              onClick={() => dispatchControlInk({ type: 'undo', page: data.deckPage })}
                            >
                              <Undo2 className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-9 w-9 p-0"
                              aria-label={t('live_ink_redo')}
                              disabled={!controlHistory.future.length}
                              onClick={() => dispatchControlInk({ type: 'redo', page: data.deckPage })}
                            >
                              <Redo2 className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-9 w-9 p-0"
                              aria-label={t('live_ink_clear')}
                              disabled={!controlHistory.strokes.length}
                              onClick={() => dispatchControlInk({ type: 'clear', page: data.deckPage })}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                            <span className="ml-auto flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              {t('live_dual_screen_active')}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="flex flex-col items-center rounded-xl border border-dashed bg-muted/30 px-4 py-10 text-center">
                    <Presentation className="mb-3 h-7 w-7 text-muted-foreground" />
                    <p className="text-sm font-medium">{t('live_deck_none')}</p>
                    <p className="mt-2 max-w-sm text-xs leading-6 text-muted-foreground">
                      {t('live_deck_hint')}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button type="button" size="sm" className="h-9" disabled={uploadingDeck} onClick={openLibrary}>
                        <Library className="mr-1.5 h-3.5 w-3.5" />
                        {t('live_deck_library')}
                      </Button>
                      <Button type="button" size="sm" variant="outline" className="h-9" disabled={uploadingDeck} onClick={() => fileInputRef.current?.click()}>
                        <FileUp className="mr-1.5 h-3.5 w-3.5" />
                        {t('live_deck_upload')}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          }
          renderPoll={(flow) => (
            <Card className="min-w-0">
              <CardContent className="p-4 sm:p-5 md:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                    {t('live_current_poll')}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-muted px-3 py-1 text-xs tabular-nums">
                      {data.poll?.voteTotal ?? 0} {t('live_answered')}
                    </span>
                    <Button size="sm" variant="outline" className="h-9" onClick={() => void openQuizPicker()}>
                      <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                      {t('live_load_from_quiz')}
                    </Button>
                    {data.poll && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-9 text-muted-foreground hover:text-destructive"
                        onClick={() => setConfirmRemovePoll(true)}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        {t('live_poll_remove')}
                      </Button>
                    )}
                    <Button size="sm" className="h-9" onClick={() => openComposer('publish')}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      {t('live_new_poll')}
                    </Button>
                  </div>
                </div>
                {data.poll ? (
                  <>
                    <p className="mb-4 break-words text-lg font-semibold leading-relaxed tracking-tight sm:text-xl">
                      {data.poll.question}
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {data.poll.options.map((option, index) => {
                        const count = data.poll?.voteCounts[index] ?? 0;
                        const total = data.poll?.voteTotal ?? 0;
                        const pct =
                          total > 0 ? Math.round((count / total) * 100) : 0;
                        return (
                          <div key={index} className="rounded-xl border p-3">
                            <div className="mb-2.5 flex items-start gap-3 text-sm">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-xs">
                                {String.fromCharCode(65 + index)}
                              </span>
                              <span className="min-w-0 flex-1 break-words">
                                {option}
                              </span>
                              <span className="shrink-0 font-mono text-xs tabular-nums">
                                {pct}%{' '}
                                <span className="text-muted-foreground">
                                  ({count})
                                </span>
                              </span>
                            </div>
                            <div
                              role="meter"
                              aria-label={option}
                              aria-valuenow={pct}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              className="h-1.5 overflow-hidden rounded-full bg-muted"
                            >
                              <div
                                className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {data.poll.voteTotal === 0 && (
                      <p className="mt-3 text-xs text-muted-foreground">
                        {t('live_results_empty')}
                      </p>
                    )}
                    {flow && <div className="mt-4">{flow}</div>}
                  </>
                ) : (
                  <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                    {t('live_no_active_poll')}
                  </p>
                )}
                {preparedPolls && (
                  <PreparedPolls
                    polls={preparedPolls}
                    launchingId={launchingPreparedId}
                    onAdd={() => openComposer('prepare')}
                    onLaunch={(poll) => void launchPrepared(poll)}
                    onEdit={(poll) => openComposer('prepare', poll)}
                    onDelete={deletePrepared}
                  />
                )}
              </CardContent>
            </Card>
          )}
          aside={
            <>
              <Card>
                <CardContent className="p-4 md:p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <Activity className="h-4 w-4 text-muted-foreground" />
                      {t('live_pulse_title')}
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      <span className="text-lg font-semibold tabular-nums text-foreground">
                        {pulseAvg === null ? '—' : pulseAvg.toFixed(1)}
                      </span>
                      {' '}/ 5 · {data.pulse.pulseTotal} {t('live_answered')}
                    </span>
                  </div>
                  {(data.pulse.pulseTotal > 0 || REACTION_KINDS.some((kind) => reactionCounts[kind])) && (
                    <div className="-mt-1 mb-2 flex justify-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                        onClick={() => setClearTarget('pulse')}
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        {t('live_clear_pulse')}
                      </Button>
                    </div>
                  )}
                  <div className="relative h-2 rounded-full bg-gradient-to-r from-emerald-200 via-muted to-amber-300">
                    {pulseAvg !== null && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
                        style={{ left: `${pulsePercent}%` }}
                      />
                    )}
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                    <span>{t('live_pulse_easy')}</span>
                    <span>{t('live_pulse_ok')}</span>
                    <span>{t('live_pulse_hard')}</span>
                  </div>
                  {pulseAvg === null && (
                    <p className="mt-3 text-xs leading-5 text-muted-foreground">
                      {t('live_pulse_empty')}
                    </p>
                  )}
                  {REACTION_KINDS.some((kind) => reactionCounts[kind]) && (
                    <div className="mt-4 border-t pt-3">
                      <p className="mb-2 text-xs font-medium text-muted-foreground">
                        {t('live_reactions_title')}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {REACTION_KINDS.filter((kind) => reactionCounts[kind]).map((kind) => (
                          <span
                            key={kind}
                            className="rounded-lg bg-muted px-2.5 py-1.5 text-sm"
                            title={t(`live_reaction_${kind}`)}
                          >
                            {REACTION_EMOJI[kind]}{' '}
                            <span className="font-mono">{reactionCounts[kind]}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          }
        />
      </main>
      <Dialog open={showLibrary} onOpenChange={setShowLibrary}>
        <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t('live_deck_library_title')}</DialogTitle>
            <DialogDescription>{t('live_deck_library_desc')}</DialogDescription>
          </DialogHeader>
          {decksLoading && decks === null ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : decksError ? (
            <p role="alert" className="py-6 text-center text-sm text-destructive">{decksError}</p>
          ) : !decks || decks.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              {t('live_deck_library_empty')}
            </p>
          ) : (
            <ul className="space-y-2">
              {decks.map((deck) => {
                const current = deck.url === data.deckUrl;
                const title = deck.title ?? t('live_deck_untitled');
                return (
                  <li key={deck.path} className={`flex items-center gap-3 rounded-xl border p-3 ${current ? 'border-primary/40 bg-primary/5' : ''}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={title}>{title}</p>
                      <p className="text-xs text-muted-foreground">
                        {[
                          deck.createdAt ? new Date(deck.createdAt).toLocaleDateString(language === 'zh-TW' ? 'zh-TW' : 'en-US') : null,
                          deck.size !== null ? formatDeckSize(deck.size) : null,
                        ].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    {current ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-primary">
                        <Check className="h-3.5 w-3.5" />
                        {t('live_deck_library_current')}
                      </span>
                    ) : (
                      <Button size="sm" className="h-9" disabled={uploadingDeck} onClick={() => void pickLibraryDeck(deck)}>
                        {t('live_deck_library_use')}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-9 w-9 shrink-0 p-0 text-muted-foreground hover:text-destructive"
                      aria-label={t('live_deck_library_delete', { title })}
                      onClick={() => setDeckToDelete(deck)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full"
            disabled={uploadingDeck}
            onClick={() => { setShowLibrary(false); fileInputRef.current?.click(); }}
          >
            <FileUp className="mr-2 h-4 w-4" />
            {t('live_deck_library_upload')}
          </Button>
        </DialogContent>
      </Dialog>
      <DeleteConfirmation
        name={confirmRemovePoll ? data.poll?.question ?? null : null}
        description={t('live_poll_remove_confirm')}
        busy={removingPoll}
        onCancel={() => setConfirmRemovePoll(false)}
        onConfirm={() => void removePoll()}
      />
      <DeleteConfirmation
        name={clearTarget === 'questions'
          ? t('live_clear_questions_name', { count: questions.length })
          : clearTarget === 'pulse' ? t('live_clear_pulse_name') : null}
        description={t(clearTarget === 'pulse' ? 'live_clear_pulse_confirm' : 'live_clear_questions_confirm')}
        busy={clearing}
        onCancel={() => setClearTarget(null)}
        onConfirm={() => void confirmClear()}
      />
      <DeleteConfirmation
        name={deckToDelete ? deckToDelete.title ?? t('live_deck_untitled') : null}
        description={t('live_deck_library_delete_confirm')}
        busy={deletingDeck}
        onCancel={() => setDeckToDelete(null)}
        onConfirm={() => void confirmDeleteDeck()}
      />
      <Dialog open={showComposer} onOpenChange={setShowComposer}>
        <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {t(editingPreparedId ? 'live_prepared_edit_title' : composerMode === 'prepare' ? 'live_prepared_new_title' : 'live_new_poll')}
            </DialogTitle>
            <DialogDescription>{t('live_options_hint')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleOpenPoll} className="space-y-3">
            <div>
              <Label htmlFor="poll-question">
                {t('live_poll_question_label')}
              </Label>
              <Textarea
                id="poll-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                rows={2}
                maxLength={500}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>{t('live_poll_options_label')}</Label>
              {options.map((option, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    className="h-11"
                    aria-label={`${t('live_poll_option_placeholder')} ${String.fromCharCode(65 + index)}`}
                    value={option}
                    maxLength={120}
                    onChange={(event) =>
                      setOptions((previous) =>
                        previous.map((item, itemIndex) =>
                          itemIndex === index ? event.target.value : item,
                        ),
                      )
                    }
                    placeholder={`${t('live_poll_option_placeholder')} ${String.fromCharCode(65 + index)}`}
                  />
                  {options.length > 2 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('live_remove_option', {
                        option: String.fromCharCode(65 + index),
                      })}
                      onClick={() =>
                        setOptions((previous) =>
                          previous.filter(
                            (_, itemIndex) => itemIndex !== index,
                          ),
                        )
                      }
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {options.length < 6 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setOptions((previous) => [...previous, ''])}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  {t('live_add_option')}
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                className="min-h-11"
                disabled={
                  isOpeningPoll ||
                  !question.trim() ||
                  options.filter((option) => option.trim()).length < 2
                }
              >
                {isOpeningPoll && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {t(composerPrimary === 'publish' ? 'live_open_poll'
                  : editingPreparedId ? 'live_prepared_save_changes' : 'live_prepared_save')}
              </Button>
              {preparedPolls && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={
                    isOpeningPoll ||
                    !question.trim() ||
                    options.filter((option) => option.trim()).length < 2
                  }
                  onClick={() => void submitComposer(composerPrimary === 'publish' ? 'save' : 'both')}
                >
                  {t(composerPrimary === 'publish' ? 'live_prepared_save' : 'live_prepared_save_and_launch')}
                </Button>
              )}
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ReactionBurstOverlay
        reactions={reactions}
        className="fixed inset-0 z-[60]"
      />

      {data.deckUrl && <PresentationStage key={data.deckUrl} ref={presentRef} open={presenting}
        url={data.deckUrl} page={data.deckPage} numPages={numDeckPages} title={data.title} joinCode={data.joinCode}
        onExit={exitPresentation} onPageChange={(page) => void changeDeckPage(page)} onNumPages={setNumDeckPages}
        reactions={<ReactionBurstOverlay reactions={reactions} className="absolute inset-0 z-[75]" />}
        annotationState={controlInk} onAnnotationAction={dispatchControlInk}
        onLiveChange={live => inkChannelRef.current?.postMessage({ type: 'live', page: data.deckPage, deckUrl: data.deckUrl, payload: live })}
        onlineCount={onlineCount}
        recording={recordingActive}
        poll={data.poll} questions={questions} moderatingId={moderatingId}
        onModerateQuestion={(item) => void handleModerate(item)}
        quizzes={quizzes} quizzesLoading={quizzesLoading} quizPickerError={quizPickerError}
        onLoadQuizzes={() => void loadQuizzesOnce()} onPickQuizQuestion={pickQuizQuestionInPanel}
        preparedPolls={preparedPolls} onLaunchPrepared={(poll) => void launchPrepared(poll)} />}

      <Dialog open={showQuizPicker} onOpenChange={setShowQuizPicker}>
        <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('live_load_from_quiz_title')}</DialogTitle>
            <DialogDescription>
              {t('live_load_from_quiz_pick_question')}
            </DialogDescription>
          </DialogHeader>
          {quizzesLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : quizPickerError ? (
            <p
              role="alert"
              className="py-6 text-center text-sm text-destructive"
            >
              {quizPickerError}
            </p>
          ) : !quizzes || quizzes.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('live_load_from_quiz_empty')}
            </p>
          ) : (
            <div className="space-y-4">
              {quizzes.map((quiz) => (
                <div key={quiz.id}>
                  <p className="mb-1.5 text-sm font-semibold">{quiz.title}</p>
                  <div className="space-y-1">
                    {quiz.questions.map((quizQuestion, index) => (
                      <button
                        key={quizQuestion.id}
                        type="button"
                        onClick={() => pickQuizQuestion(quizQuestion)}
                        className="block min-h-11 w-full whitespace-normal break-words rounded-lg border px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:border-foreground/30"
                      >
                        {index + 1}. {quizQuestion.questionText}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
