'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ClipboardList, Copy } from 'lucide-react';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { LiveQRCode } from '@/components/live/JoinQRCode';
import { LiveSurveyEditor } from '@/components/live/LiveSurveyEditor';
import { LiveSurveyResults } from '@/components/live/LiveSurveyResults';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/page-state';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { supabase } from '@/lib/supabase';
import { liveSurveyKinds, liveSurveyPath, liveSurveyTemplate, type LiveSurvey, type LiveSurveyDraft, type LiveSurveyKind } from '@/lib/live-survey';

type Session = { title: string; join_code: string };
type Editor = { kind: LiveSurveyKind; initial: LiveSurveyDraft; id?: string };
const surveyFields = 'id,title,kind,status,questions';

export default function LiveClassroomSurveysPage() {
  const { id } = useParams<{ id: string }>();
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const [session, setSession] = useState<Session | null>(null);
  const [surveys, setSurveys] = useState<LiveSurvey[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async (signal?: AbortSignal) => {
    setState('loading');
    try {
      const client = supabase();
      const sessionQuery = client.from('live_sessions').select('title,join_code').eq('id', id).maybeSingle();
      const surveyQuery = client.from('live_class_surveys').select(surveyFields).eq('session_id', id).order('created_at', { ascending: false });
      const [found, list] = await Promise.all(signal
        ? [sessionQuery.abortSignal(signal), surveyQuery.abortSignal(signal)]
        : [sessionQuery, surveyQuery]);
      if (signal?.aborted) return;
      if (found.error || !found.data || list.error) throw new Error('Cannot load surveys');
      setSession(found.data);
      setSurveys(list.data);
      setSelectedId(list.data[0]?.id);
      setEditor(null);
      setState('ready');
    } catch {
      if (!signal?.aborted) setState('error');
    }
  }, [id]);

  useEffect(() => {
    const request = new AbortController();
    void load(request.signal);
    return () => request.abort();
  }, [load]);

  function showSurvey(row: LiveSurvey) {
    setSurveys(current => current.some(item => item.id === row.id) ? current.map(item => item.id === row.id ? row : item) : [row, ...current]);
    setSelectedId(row.id);
    setEditor(null);
  }

  async function save(draft: LiveSurveyDraft) {
    if (!editor || busy) return;
    setError(false);
    setBusy(true);
    try {
      const table = supabase().from('live_class_surveys');
      const query = editor.id
        ? table.update(draft).eq('id', editor.id).eq('session_id', id).eq('status', 'draft')
        : table.insert({ ...draft, session_id: id, kind: editor.kind });
      const result = await query.select(surveyFields).maybeSingle();
      if (result.error || !result.data) throw new Error('Cannot save survey');
      showSurvey(result.data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(survey: LiveSurvey) {
    if (busy) return;
    setError(false);
    setBusy(true);
    try {
      const result = await supabase().from('live_class_surveys')
        .update({ status: survey.status === 'open' ? 'closed' : 'open' })
        .eq('status', survey.status).eq('id', survey.id).eq('session_id', id).select(surveyFields).maybeSingle();
      if (result.error || !result.data) throw new Error('Cannot update survey status');
      showSurvey(result.data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (state === 'loading') return <PageLoader />;
  if (state !== 'ready' || !session) return <ErrorState
    title={zh ? '無法載入課堂問卷' : 'Could not load class surveys'}
    retryLabel={zh ? '重新載入' : 'Retry'}
    onRetry={() => void load()}
  />;

  const selected = surveys.find(item => item.id === selectedId);
  const templateLabels = zh
    ? { before: '課前了解', after: '課後回饋', custom: '空白問卷' }
    : { before: 'Before class', after: 'After class', custom: 'Blank survey' };
  const statusLabels = zh
    ? { draft: '草稿', open: '收件中', closed: '已停止收件' }
    : { draft: 'Draft', open: 'Accepting responses', closed: 'Closed' };

  return (
    <div className="space-y-6">
      <PageHeader heading={zh ? '課堂問卷' : 'Classroom surveys'} text={session.title} actions={
        <Button asChild variant="outline"><Link href="/live/sessions"><ArrowLeft className="mr-2 h-4 w-4" />{zh ? '返回課堂列表' : 'Back to sessions'}</Link></Button>
      } />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2.5fr)]">
        <Card className="min-w-0 shadow-none">
          <CardHeader><CardTitle>{zh ? '問卷列表' : 'Surveys'}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {liveSurveyKinds.map(kind => <Button type="button" variant="outline" size="sm" key={kind} disabled={busy || Boolean(editor)}
                onClick={() => { setError(false); setEditor({ kind, initial: liveSurveyTemplate(kind, zh) }); }}>
                {templateLabels[kind]}
              </Button>)}
            </div>
            {surveys.length > 0 && <ul className="space-y-2">
              {surveys.map(survey => <li key={survey.id}>
                <button type="button" disabled={busy || Boolean(editor)} aria-pressed={survey.id === selectedId}
                  className="w-full rounded-lg border p-3 text-left text-sm aria-pressed:border-primary aria-pressed:bg-accent"
                  onClick={() => { setSelectedId(survey.id); setError(false); }}>
                  <span className="block break-words font-medium">{survey.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{statusLabels[survey.status]}</span>
                </button>
              </li>)}
            </ul>}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          {error && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
            {zh ? '操作未完成，請重新載入後再試。' : 'Could not complete the action. Reload and try again.'}
          </p>}
          {editor ? <LiveSurveyEditor initial={editor.initial} zh={zh} busy={busy} onSave={draft => void save(draft)}
            onCancel={() => { setError(false); setEditor(null); }} />
            : selected ? <>
              <Card className="shadow-none">
                <CardHeader className="space-y-3">
                  <div>
                    <CardTitle className="break-words">{selected.title}</CardTitle>
                    <p className="mt-2 text-sm text-muted-foreground">{statusLabels[selected.status]}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selected.status === 'draft' && <Button type="button" variant="outline" disabled={busy}
                      onClick={() => setEditor({ kind: selected.kind, id: selected.id, initial: selected })}>
                      {zh ? '編輯草稿' : 'Edit draft'}
                    </Button>}
                    <Button type="button" disabled={busy} variant={selected.status === 'open' ? 'outline' : 'default'}
                      onClick={() => void changeStatus(selected)}>
                      {selected.status === 'open' ? (zh ? '停止收件' : 'Stop accepting responses')
                        : selected.status === 'closed' ? (zh ? '重新開放' : 'Reopen survey') : (zh ? '開放收件' : 'Open survey')}
                    </Button>
                  </div>
                </CardHeader>
                {selected.status === 'open' && <CardContent>
                  <SurveyShare key={selected.id} path={liveSurveyPath(session.join_code, selected.id)} zh={zh} />
                </CardContent>}
              </Card>
              {selected.status !== 'draft' && <LiveSurveyResults key={selected.id} survey={selected} zh={zh} />}
            </> : <EmptyState compact icon={ClipboardList} title={zh ? '建立第一份課堂問卷' : 'Create your first classroom survey'} />}
        </div>
      </div>
    </div>
  );
}

function SurveyShare({ path, zh }: { path: string; zh: boolean }) {
  const { isCopied, copy } = useCopyFeedback();
  const [copyError, setCopyError] = useState(false);
  const url = new URL(path, window.location.origin).href;

  return (
    <div className="flex flex-wrap items-start gap-4">
      <LiveQRCode path={path} size={112} label={zh ? '掃描問卷 QR Code' : 'Scan the survey QR code'} />
      <div className="min-w-0 flex-1 basis-48 space-y-2">
        <label className="block text-sm font-medium" htmlFor="survey-share-url">{zh ? '學生填答連結' : 'Student response link'}</label>
        <Input id="survey-share-url" readOnly value={url} onFocus={event => event.target.select()} />
        <Button type="button" variant="outline" size="sm" onClick={() => {
          setCopyError(false);
          void copy(url).catch(() => setCopyError(true));
        }}>
          <Copy className="mr-2 h-4 w-4" />{isCopied() ? (zh ? '已複製' : 'Copied') : (zh ? '複製連結' : 'Copy link')}
        </Button>
        {copyError && <p role="status" className="text-sm text-muted-foreground">{zh ? '請選取上方連結並手動複製。' : 'Select and copy the link above.'}</p>}
      </div>
    </div>
  );
}
