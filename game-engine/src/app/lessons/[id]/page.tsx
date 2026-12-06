"use client"

import React, { useState, useEffect, useRef, use, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Star, ChevronRight, ChevronLeft, FileSpreadsheet, Zap } from 'lucide-react'
import { lessons as legacyLessons } from '@/data/lessons'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { State, type ChatMessage } from '@/types/lesson'
import { getProgress, updateLessonProgress, wholeGameTimeKnown } from '@/lib/progress'
import { saveLearningRecord, saveLeaderboardEntry, saveGuestPlayStats, getPlayerRank, getLeaderboardStats, getPublicLesson, checkLessonAnswer, ANSWER_CHECK_UNAVAILABLE, type AnswerCheck, type PublicLesson } from '@/lib/supabase'
import { MentorAvatar } from '@/components/MentorAvatar'
import { LessonAnswer, LessonDiscussion, LessonMarkdown, ChallengeHeading } from '@/components/LessonChallenge'
import { DISCUSSION_RESPONSE_MAX_LENGTH, interactiveMaterialUrl, introMentorPrompts, lessonStage, lessonTabs, mentorGreeting, mentorPrompts, readLearningFlow, readLessonChallengeType } from '@/lib/lesson-presentation'
import { attachLessonChatMessages, getLearningRecordId, getOrCreateQuestionCount, incrementQuestionCount, saveChatMessage, saveGuestChatMessage, hasLinkedStudent } from '@/lib/supabase'
import { LessonChatLog, type LoggedMessage } from '@/lib/chat-log'
import { getPublicGameManifest } from '@/lib/game-manifest'
import { claimAssignment, gameStorageKey } from '@/lib/game-storage'
import { getDeviceId } from '@/lib/device-id'
import type { Lesson } from '@/types/lesson'
import type { GameDefinition } from '@/types/game'
import { GameBrand } from '@/components/GameBrand'
import { MissionBrief } from '@/components/MissionBrief'
import { gameThemeStyle, gameVisualTemplate } from '@/lib/mission'
import { mentorForTemplate } from '@/lib/mentor'
import { experienceForTemplate } from '@/lib/template-experience'
import { GameLoadingShell } from '@/components/GameLoadingShell'
import { tutorLessonInfo, type ChatContext } from '@/lib/tutor-context'
import { formatExerciseContent, formatExplanation, tutorReply } from '@/lib/lesson-format'
import { LessonReading, InteractiveMaterial } from '@/components/lesson/LessonReading'
import { TutorChatPanel } from '@/components/lesson/TutorChatPanel'
import { LessonRewardDialog } from '@/components/lesson/LessonRewardDialog'

// A miss before this many attempts shows only retry feedback, not the
// worked answer - see handleAnswerSubmit.
const REVEAL_EXPLANATION_AFTER_ATTEMPTS = 3;

export default function ExcelLearningPlatform({
  params,
  gameId,
  assignmentId,
}: {
  params: Promise<{ id: string }>
  gameId?: string
  assignmentId?: string | null
}) {
  const resolvedParams = use(params);
  const [gameDefinition, setGameDefinition] = useState<GameDefinition | null>(null);
  const visualTemplate = gameVisualTemplate(gameDefinition?.settings.theme);
  const mentor = mentorForTemplate(visualTemplate);
  const experience = experienceForTemplate(visualTemplate);
  const [gameLoading, setGameLoading] = useState(Boolean(gameId));
  const [gameLessons, setGameLessons] = useState<Lesson[]>(gameId ? [] : legacyLessons);
  const [gameLoadError, setGameLoadError] = useState<string | null>(null);
  const lessons = gameLessons;
  const storageKey = (key: string) => gameStorageKey(gameId, key);
  const discussionResponseKey = (lessonId: string) => {
    const student = localStorage.getItem(storageKey('student_id'));
    return student ? storageKey(`lesson_${lessonId}_discussion:${student}`) : null;
  };
  // The explanation the server gave when a lesson was solved, kept for reviewing the lesson later
  const explanationKey = (lessonId: string, discussion: boolean) => {
    if (!discussion) return storageKey(`lesson_${lessonId}_explanation`);
    const key = discussionResponseKey(lessonId);
    return key ? `${key}:reference` : null;
  };
  const readExplanation = (lessonId: string, discussion: boolean) => {
    try {
      const key = explanationKey(lessonId, discussion);
      return key ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  };
  const rememberExplanation = (lessonId: string, explanation: string | null, discussion: boolean) => {
    try {
      const key = explanationKey(lessonId, discussion);
      if (key && explanation) localStorage.setItem(key, explanation);
    } catch {
      // Private mode or full storage: the explanation just isn't shown when reviewing
    }
  };
  // No leading /games here - basePath already adds it to every next/link href
  // and router.push() call.
  const lessonHref = (lessonId: string) =>
    gameId
      ? `/${gameId}/lessons/${lessonId}${assignmentId ? `?assignment=${encodeURIComponent(assignmentId)}` : ''}`
      : `/lessons/${lessonId}`;
  const homeHref = gameId
    ? `/${gameId}${assignmentId ? `?assignment=${encodeURIComponent(assignmentId)}` : ''}`
    : '/';

  useEffect(() => {
    if (!gameId) return;
    claimAssignment(gameId, assignmentId ?? null);
    getPublicGameManifest(gameId)
      .then(manifest => {
        if (!manifest.lessons.some(lesson => lesson.lesson_id === resolvedParams.id)) {
          throw new Error('這個關卡不屬於指定的遊戲');
        }
        setGameDefinition(manifest);
        setGameLessons(manifest.lessons);
        setGameLoadError(null);
      })
      .catch(error => {
        console.error('Failed to load game manifest:', error);
        setGameLoadError(error instanceof Error ? error.message : '遊戲載入失敗');
      })
      .finally(() => setGameLoading(false));
  }, [gameId, assignmentId, resolvedParams.id]);

  useEffect(() => {
    if (!gameId) return;
    // Another tab of this game on another class link may have taken the shared assignment
    // pointer: take it back when this one is in front again, so this lesson keeps its own sign-in
    const handleVisible = () => {
      if (document.visibilityState === 'visible') claimAssignment(gameId, assignmentId ?? null);
    };
    document.addEventListener('visibilitychange', handleVisible);
    return () => document.removeEventListener('visibilitychange', handleVisible);
  }, [gameId, assignmentId]);
  const [showRewardDialog, setShowRewardDialog] = useState(false);
  const [completionTime, setCompletionTime] = useState<string | null>(null);
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const [leaderboardStats, setLeaderboardStats] = useState<{
    total_participants: number;
    fastest_time: string;
    average_time: string;
  }>({
    total_participants: 0,
    fastest_time: '--:--',
    average_time: '--:--'
  });
  const [lessonState, setLessonState] = useState<State>({
    currentLesson: resolvedParams.id,
    completed: false,
    stars: 0,
    completedLessons: [],
    answer: "",
    hasSubmitted: false,
    isCorrect: false,
    showChat: false,
    exp: 0,
    level: 1,
    dailyProgress: 0,
    dailyGoal: 50,
    streak: 1
  });
  const [isExpanded, setIsExpanded] = useState(false);
  // Exercises arrive with their question only: answers are checked on the server (checkLessonAnswer)
  // (answer/explanation only arrive from a database without migration 20261129150000)
  const [exercisesData, setExercisesData] = useState<Array<{question: string, answer?: string, explanation?: string}>>([]);
  const [currentExplanation, setCurrentExplanation] = useState<string | null>(null);
  const [checkingAnswer, setCheckingAnswer] = useState(false);
  const answerInFlight = useRef(false);
  const [answerCheckFailed, setAnswerCheckFailed] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // 追蹤"檢查答案"的嘗試次數
  const [answerAttempts, setAnswerAttempts] = useState<number>(0);

  // This lesson's AI tutor chat, for a linked student: saved as it is sent and tied to the
  // learning record when the lesson is completed (see lib/chat-log.ts)
  const [chatLog] = useState(() => new LessonChatLog());

  const [legacyMaterials, setLegacyMaterials] = useState<{ id: string; lesson: PublicLesson | null } | null>(null);

  // 修改 getLessonNumber 函數使用 lesson_id
  const getLessonNumber = (lessonId: string): number => {
    const configuredLesson = lessons.find(lesson => lesson.lesson_id === lessonId);
    if (gameId) return configuredLesson?.number ?? 0;

    // Direct mapping of lesson UUIDs to numbers
    const lessonMapping: {[key: string]: number} = {
      "a1b2c3d4-e5f6-47a8-9b0c-1d2e3f4a5b6c": 1, 
      "b2c3d4e5-f6a7-58b9-ac0d-2e3f4a5b6c7d": 2, 
      "d4e5f6a7-b8c9-7adb-ce2f-4a5b6c7d8e9f": 3, 
      "c3d4e5f6-a7b8-69ca-bd1e-3f4a5b6c7d8e": 4, 
      "e5f6a7b8-c9da-8bec-df3a-5b6c7d8e9f0a": 5
    };
    
    // Return the mapped number or fallback to finding the lesson in the lessons array
    return lessonMapping[lessonId] || configuredLesson?.number || 0;
  };

  const isIntroLesson = (lessonId: string) => {
    const lesson = lessons.find(item => item.lesson_id === lessonId);
    return lesson?.role === 'intro' || (!gameId && lesson?.number === 0);
  };

  const isFinalLesson = (lessonId: string) => {
    const lesson = lessons.find(item => item.lesson_id === lessonId);
    return lesson?.role === 'final' || lesson?.isFinal === true || (!gameId && lesson?.number === 5);
  };

  // 修改 getNextLessonId 函數
  const getNextLessonId = (currentId: string): string | null => {
    const currentIndex = lessons.findIndex(lesson => lesson.lesson_id === currentId);
    return currentIndex >= 0 ? lessons[currentIndex + 1]?.lesson_id ?? null : null;
  };

  // 修改 getPrevLessonId 函數
  const getPrevLessonId = (currentId: string): string | null => {
    const currentIndex = lessons.findIndex(lesson => lesson.lesson_id === currentId);
    return currentIndex > 0 ? lessons[currentIndex - 1]?.lesson_id ?? null : null;
  };

  // Define the function with useCallback to avoid redefining on every render
  const fetchExercisesAndProgress = useCallback(async (currentLessonId: string) => {
    try {
      // 每次加載課程時都重置答案嘗試次數為0
      setAnswerAttempts(0);
      
      // New game routes receive exercises in the safe public manifest. The
      // direct lessons query remains only for the legacy Excel route.
      const configuredLesson = lessons.find(lesson => lesson.lesson_id === currentLessonId);
      let practiceExercises = configuredLesson?.practiceExercises;
      let currentChallengeType = configuredLesson?.challengeType;

      if (!gameId) {
        const lesson = await getPublicLesson(currentLessonId);
        if (!lesson) return;
        practiceExercises = lesson.practice_exercises;
        currentChallengeType = readLessonChallengeType(lesson.challenge_type);
      }

      if (practiceExercises) {
        const parsedExercises = typeof practiceExercises === 'string'
          ? JSON.parse(practiceExercises)
          : practiceExercises;
        setExercisesData(parsedExercises);
      } else {
        setExercisesData([]);
      }

      // Get progress
      const progress = getProgress(gameId, lessons[0]?.lesson_id);
      const isLessonCompleted = progress.completedLessons.includes(currentLessonId);
      
      // 記錄關卡開始時間
      if (!isLessonCompleted) {
        const now = new Date();
        const lessonStartTime = new Date(now.toISOString());
        localStorage.setItem(storageKey(`lesson_${currentLessonId}_start_time`), lessonStartTime.toISOString());

        // The first visited lesson starts this game's timer. This removes the
        // old assumptions that level 1 starts and level 5 ends every game.
        if (!localStorage.getItem(storageKey('start_time'))) {
          localStorage.setItem(storageKey('start_time'), lessonStartTime.toISOString());
        }
      }
      
      const responseKey = isLessonCompleted && currentChallengeType === 'discussion' ? discussionResponseKey(currentLessonId) : null;
      const previousDiscussion = responseKey ? localStorage.getItem(responseKey) : null;
      // Set current lesson state based on progress
      setLessonState(prev => ({
        ...prev,
        currentLesson: currentLessonId,
        stars: progress.stars,
        completedLessons: progress.completedLessons,
        hasSubmitted: isLessonCompleted,
        isCorrect: isLessonCompleted,
        // 僅在切換課程時重置答案，避免輸入時被清空
        answer: previousDiscussion ?? (prev.currentLesson !== currentLessonId ? "" : prev.answer),
        exp: progress.exp,
        level: progress.level,
        dailyProgress: progress.dailyProgress,
        streak: progress.streak || 1
      }));

      // A lesson already completed shows the explanation the server gave when it was solved
      setCurrentExplanation(isLessonCompleted ? readExplanation(currentLessonId, currentChallengeType === 'discussion') : null);

      // 讀取完成時間和排行榜統計
      if (showRewardDialog) {
        const savedTime = localStorage.getItem(storageKey('completion_time'));
        if (savedTime) {
          setCompletionTime(savedTime);
        }

        // 獲取玩家排名
        const studentId = localStorage.getItem(storageKey('student_id')) || 'guest';
        if (localStorage.getItem(storageKey('student_ref_id'))) {
          getPlayerRank(studentId, gameId, assignmentId)
            .then(rank => setPlayerRank(rank))
            .catch(error => console.error('Failed to fetch player rank:', error));
        } else {
          setPlayerRank(null);
        }

        // 獲取排行榜統計數據
        getLeaderboardStats(gameId, assignmentId)
          .then(stats => {
            setLeaderboardStats(stats);
          })
          .catch(error => {
            console.error('Failed to fetch leaderboard stats:', error);
          });
      }

    } catch (error) {
      console.error('Error in fetchExercisesAndProgress:', error instanceof Error ? error.message : JSON.stringify(error));
    }
  }, [showRewardDialog, gameId, assignmentId, lessons]);

  useEffect(() => {
    // Initialize student ID and name if not already set
    if (!localStorage.getItem(storageKey('student_id'))) {
      const randomId = 'user_' + Math.random().toString(36).substring(2, 10);
      localStorage.setItem(storageKey('student_id'), randomId);
    }
    
    if (!localStorage.getItem(storageKey('student_name'))) {
      localStorage.setItem(storageKey('student_name'), 'Anonymous User');
    }
    
    // 獲取當前課程 ID
    const currentLessonId = resolvedParams.id;
    
    // Call the fetchExercisesAndProgress function
    fetchExercisesAndProgress(currentLessonId);
    
  }, [resolvedParams.id, showRewardDialog, fetchExercisesAndProgress, gameId, assignmentId]);


  useEffect(() => {
    const id = lessonState.currentLesson;
    if (gameId || !id) return;
    let active = true;
    void getPublicLesson(id).then(lesson => {
      if (active) setLegacyMaterials({ id, lesson });
    }, () => {
      if (active) setLegacyMaterials({ id, lesson: null });
    });
    return () => { active = false; };
  }, [lessonState.currentLesson, gameId]);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      content: mentorGreeting(undefined, undefined, mentor.name, mentor.greetingLead),
      isUser: false,
      timestamp: new Date()
    }
  ]);

  const [chatInput, setChatInput] = useState('');
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatThreadRef = useRef<HTMLDivElement>(null);
  const followChat = useRef(true);
  useEffect(() => {
    const viewport = chatScrollRef.current;
    const thread = chatThreadRef.current;
    if (!lessonState.showChat || !viewport || !thread) return;

    const followLatest = () => {
      if (followChat.current) viewport.scrollTop = viewport.scrollHeight;
    };
    followLatest();
    // Replies, Markdown and images can change the thread height after React renders.
    const observer = new ResizeObserver(followLatest);
    observer.observe(thread);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [lessonState.showChat]);

  const tabsRef = useRef<HTMLDivElement>(null);
  const chatPanelRef = useRef<HTMLDivElement>(null);
  const chatToggleRef = useRef<HTMLButtonElement>(null);
  const [wasCompletedOnEntry, setWasCompletedOnEntry] = useState(false);
  const [compactChat, setCompactChat] = useState(false);
  useEffect(() => {
    setWasCompletedOnEntry(getProgress(gameId).completedLessons.includes(resolvedParams.id));
  }, [gameId, resolvedParams.id]);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 1099px)');
    const update = () => setCompactChat(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!lessonState.showChat || !(compactChat || isExpanded)) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [lessonState.showChat, compactChat, isExpanded]);
  useEffect(() => {
    const syncFullscreenState = () => {
      if (!document.fullscreenElement) setIsExpanded(false);
    };
    document.addEventListener('fullscreenchange', syncFullscreenState);
    return () => document.removeEventListener('fullscreenchange', syncFullscreenState);
  }, []);
  useEffect(() => {
    if (!lessonState.showChat && document.fullscreenElement === chatPanelRef.current) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }, [lessonState.showChat]);
  useEffect(() => {
    if (!lessonState.showChat) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const fallbackFocus = chatToggleRef.current;
    const frame = requestAnimationFrame(() => chatInputRef.current?.focus({ preventScroll: true }));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLessonState(previous => ({ ...previous, showChat: false }));
        return;
      }
      if (event.key !== 'Tab' || !(compactChat || isExpanded)) return;
      const elements = Array.from(chatPanelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, input:not([type="file"]), summary, a[href], [tabindex="0"]') || []).filter(element => element.offsetParent !== null);
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus({ preventScroll: true }); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus({ preventScroll: true }); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      else fallbackFocus?.focus({ preventScroll: true });
    };
  }, [lessonState.showChat, compactChat, isExpanded]);
  const router = useRouter();

  // 修改獲取當前課程的方式
  const currentLesson = lessons.find(lesson => lesson.lesson_id === lessonState.currentLesson);
  const currentLessonIndex = lessons.findIndex(lesson => lesson.lesson_id === lessonState.currentLesson);
  const nextLesson = currentLessonIndex >= 0 ? lessons[currentLessonIndex + 1] : undefined;
  const promptOptions = isIntroLesson(lessonState.currentLesson) ? introMentorPrompts : mentorPrompts;
  const legacy = legacyMaterials?.id === lessonState.currentLesson ? legacyMaterials : null;
  const challengeType = gameId ? currentLesson?.challengeType : readLessonChallengeType(legacy?.lesson?.challenge_type);
  const discussion = challengeType === 'discussion';
  const stage = lessonStage(wasCompletedOnEntry, lessonState.hasSubmitted, discussion || lessonState.isCorrect);
  const greeting = mentorGreeting(currentLesson?.title, currentLesson?.mission?.mentorMessage, mentor.name, mentor.greetingLead);
  useEffect(() => {
    setChatMessages(previous => previous.map(message => message.id === '1' ? { ...message, content: greeting } : message));
  }, [greeting]);

  useEffect(() => {
    // Save initial welcome message to local state instead of Supabase
    const saveInitialMessage = () => {
      try {
        // The greeting opens the lesson's chat; it is saved with the first question
        chatLog.reset([{
          content: mentorGreeting(currentLesson?.title, currentLesson?.mission?.mentorMessage, mentor.name, mentor.greetingLead),
          is_user: false,
          timestamp: new Date().toISOString(),
        }]);
      } catch (err) {
        console.error('Error saving initial message to local state:', err);
      }
    };
    
    saveInitialMessage();
  }, [chatLog, lessonState.currentLesson, currentLesson?.title, currentLesson?.mission?.mentorMessage, mentor.name, mentor.greetingLead]);

  // Checks an answer on the server. Until the database has check_lesson_answer, the exercises
  // still carry their answers and the answer is compared here, as before.
  const checkAnswer = async (lessonId: string, answer: string, reveal = false): Promise<AnswerCheck | null> => {
    const check = await checkLessonAnswer(gameId, lessonId, answer, reveal);
    if (check !== ANSWER_CHECK_UNAVAILABLE) return check;
    const exercise = exercisesData[0];
    if (typeof exercise?.answer !== 'string') return null;
    const correct = answer.trim().toLowerCase() === exercise.answer.trim().toLowerCase();
    return { correct, explanation: correct || (reveal && !isFinalLesson(lessonId)) ? exercise.explanation ?? null : null };
  };

  const completeLesson = async (lessonId: string, attempts: number, response?: string) => {
    const now = new Date();
    const storedStart = localStorage.getItem(storageKey(`lesson_${lessonId}_start_time`));
    const startTime = storedStart ? new Date(storedStart) : now;
    const startedAt = Number.isNaN(startTime.getTime()) ? now : startTime;
    const completedAt = now.toISOString();
    const timeSpent = Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 1000));
    const studentId = localStorage.getItem(storageKey('student_id')) || 'guest';
    const studentName = localStorage.getItem(storageKey('student_name')) || 'Guest User';
    const linked = hasLinkedStudent(gameId);
    const final = isFinalLesson(lessonId);
    const prelude = isIntroLesson(lessonId);

    const record = await saveLearningRecord({
      student_id: studentId,
      student_name: studentName,
      lesson_id: lessonId,
      started_at: startedAt.toISOString(),
      completed_at: completedAt,
      time_spent_seconds: timeSpent,
      answer_attempts: attempts,
      game_id: gameId ?? null,
      game_assignment_id: assignmentId ?? null,
      ...(response !== undefined ? { discussion_response: response } : {}),
    });
    if (record[0]) await savePendingChatData(record[0].id);

    if (gameId && !linked) {
      await saveGuestPlayStats({
        game_id: gameId,
        lesson_id: lessonId,
        started_at: startedAt.toISOString(),
        completed_at: completedAt,
        time_spent_seconds: timeSpent,
        answer_attempts: attempts,
        is_final_lesson: final,
      });
    }

    const completionsKey = storageKey('completions');
    const completions = JSON.parse(localStorage.getItem(completionsKey) || '[]');
    if (!completions.some((entry: { lessonId: string }) => entry.lessonId === lessonId)) {
      localStorage.setItem(completionsKey, JSON.stringify([...completions, { lessonId, completedAt }]));
    }

    const firstLessonStart = localStorage.getItem(storageKey(`lesson_${lessons[0]?.lesson_id}_start_time`));
    const gameStart = new Date(localStorage.getItem(storageKey('start_time')) || firstLessonStart || startedAt);
    const totalSeconds = final && Number.isFinite(gameStart.getTime())
      ? Math.max(0, Math.floor((now.getTime() - gameStart.getTime()) / 1000))
      : timeSpent;
    const elapsed = `${Math.floor(totalSeconds / 60)}分${totalSeconds % 60}秒`;
    localStorage.setItem(storageKey('completion_time'), elapsed);

    const progress = updateLessonProgress(
      lessonId,
      prelude ? 0 : gameDefinition?.settings.rewards?.starsPerLesson ?? 10,
      prelude ? 0 : gameDefinition?.settings.rewards?.xpPerLesson ?? 20,
      gameId,
      lessons[0]?.lesson_id,
    );
    setLessonState(previous => previous.currentLesson === lessonId ? {
      ...previous,
      completedLessons: progress.completedLessons,
      stars: progress.stars,
      exp: progress.exp,
      level: progress.level,
    } : previous);

    if (final && (record.length > 0 || !linked) && wholeGameTimeKnown(gameId)) {
      try {
        await saveLeaderboardEntry({
          student_id: studentId,
          student_name: studentName,
          completion_time_seconds: totalSeconds,
          completion_time_string: elapsed,
          completed_at: completedAt,
          stars_earned: gameDefinition?.settings.rewards?.claimCost ?? 50,
          game_id: gameId ?? null,
        });
      } catch (error) {
        console.error('Failed to save leaderboard entry:', error);
      }
    }

    return record.length > 0 || !linked;
  };

  const handleAnswerSubmit = async () => {
    const lessonId = lessonState.currentLesson;
    const answer = lessonState.answer.trim();
    if (answerInFlight.current || !exercisesData[0] || !answer ||
      (discussion && Array.from(answer).length > DISCUSSION_RESPONSE_MAX_LENGTH) ||
      getProgress(gameId, lessons[0]?.lesson_id).completedLessons.includes(lessonId)) return;
    const final = isFinalLesson(lessonId);
    const responseKey = discussion ? discussionResponseKey(lessonId) : null;
    answerInFlight.current = true;
    setCheckingAnswer(true);
    setAnswerCheckFailed(false);

    try {
      const check = await checkAnswer(lessonId, answer);
      if (!check || (discussion && !check.discussionSubmitted)) {
        setAnswerCheckFailed(true);
        return;
      }

      const attempts = answerAttempts + 1;
      const completed = discussion || check.correct;
      const savedHere = completed ? await completeLesson(lessonId, attempts, discussion ? answer : undefined) : false;
      setAnswerAttempts(attempts);

      if (discussion && savedHere && responseKey) {
        try { localStorage.setItem(responseKey, answer); } catch { /* The linked student's record is already saved. */ }
      }
      if ((discussion || !final) && completed) {
        rememberExplanation(lessonId, check.explanation, discussion);
        setCurrentExplanation(check.explanation);
      } else if (!final && attempts >= REVEAL_EXPLANATION_AFTER_ATTEMPTS) {
        void revealExplanation();
      }

      setLessonState(previous => previous.currentLesson === lessonId ? {
        ...previous,
        hasSubmitted: true,
        isCorrect: check.correct,
        answer: discussion && !savedHere ? '' : previous.answer,
      } : previous);
    } catch (error) {
      console.error('Could not complete the lesson:', error);
      setAnswerCheckFailed(true);
    } finally {
      answerInFlight.current = false;
      setCheckingAnswer(false);
    }
  };

  const handleNextLesson = () => {
    const nextId = getNextLessonId(lessonState.currentLesson);
    if (nextId) {
      router.push(lessonHref(nextId));
    }
  };

  const handlePrevLesson = () => {
    const prevId = getPrevLessonId(lessonState.currentLesson);
    if (prevId) {
      router.push(lessonHref(prevId));
    }
  };

  // 前導課程完成處理（不給星星與經驗值）
  const handlePreludeComplete = () => {
    // 標記為完成但不增加星星/XP
    updateLessonProgress(lessonState.currentLesson, 0, 0, gameId, lessons[0]?.lesson_id);
    setLessonState(prev => ({
      ...prev,
      hasSubmitted: true,
      isCorrect: true,
      completedLessons: Array.from(new Set([...(prev.completedLessons || []), prev.currentLesson]))
    }));
    // 直接前往下一關
    handleNextLesson();
  };

  const handleAnswerChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setLessonState(prev => ({
      ...prev,
      answer: e.target.value,
      // Only reset hasSubmitted and isCorrect when the user changes the answer
      // after having submitted a wrong answer
      ...(prev.hasSubmitted && !prev.isCorrect ? {
        hasSubmitted: false,
        isCorrect: false
      } : {})
    }));
  };

  const toggleChat = () => {
    setLessonState(prev => ({
      ...prev,
      showChat: !prev.showChat
    }));
  };

  const toggleExpand = async () => {
    if (isExpanded) {
      if (document.fullscreenElement === chatPanelRef.current) {
        await document.exitFullscreen().catch(() => undefined);
      }
      setIsExpanded(false);
      return;
    }

    setIsExpanded(true);
    try {
      await chatPanelRef.current?.requestFullscreen();
    } catch {
      // Keep the viewport-filling layout as a fallback when native fullscreen
      // is unavailable or blocked by the browser.
    }
  };

  const lessonNumber = getLessonNumber(lessonState.currentLesson);
  const intro = isIntroLesson(lessonState.currentLesson);
  const final = isFinalLesson(lessonState.currentLesson);
  const contentLoading = !gameId && !legacy;
  const savedMarkdown = gameId ? currentLesson?.markdownContent : legacy?.lesson?.markdown_content;
  const savedTeaching = gameId ? currentLesson?.teachingContent : legacy?.lesson?.teaching_content;
  const lessonMarkdown = savedMarkdown?.trim() || savedTeaching?.trim();
  const interactiveUrl = gameId ? currentLesson?.geniallyLink : interactiveMaterialUrl(legacy?.lesson?.genially_link);
  const flow = gameId ? currentLesson?.learningFlow : readLearningFlow(legacy?.lesson?.learning_flow);
  const showTabs = lessonTabs({ intro, final, flow, interactive: Boolean(interactiveUrl), challengeType });
  const challengeTab = showTabs.find(tab => tab !== 'content');

  const handleCancelImage = () => {
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async () => {
    const hasContent = chatInput.trim() || imagePreview;
    if (!hasContent || contentLoading) return;

    const newMessage: ChatMessage = {
      id: crypto.randomUUID(),
      content: chatInput.trim(),
      isUser: true,
      timestamp: new Date(),
      imageUrl: imagePreview || undefined
    };
    
    const replyId = crypto.randomUUID();
    const finishReply = (content: string) => setChatMessages(previous =>
      previous.map(message => message.id === replyId ? { ...message, content } : message)
    );
    followChat.current = true;
    setChatMessages(prev => [...prev, newMessage, {
      id: replyId,
      content: '',
      isUser: false,
      timestamp: new Date(),
    }]);
    setChatInput('');
    
    // 重置輸入框高度為固定值
    const textarea = chatInputRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
    }
    
    // 保存圖片URL，然後清空圖片預覽
    const currentImageUrl = imagePreview;
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    
    try {
      const studentId = localStorage.getItem(storageKey('student_id')) || 'anonymous';
      
      // 檢查用戶是否已完成此課程（答案正確且已提交）
      const hasCompletedLesson = lessonState.hasSubmitted && (discussion || lessonState.isCorrect);
      let learningRecordId: string | null = null;
      
      // 如果已完成課程，則嘗試獲取現有的learning_record_id
      if (hasCompletedLesson) {
        learningRecordId = await getLearningRecordId(studentId, lessonState.currentLesson, gameId);
      }
      
      // Where a message of this exchange is saved: a guest's right away without identity, a
      // completed lesson's with its learning record, otherwise as sent and tied to the record later
      const recordMessage = async (content: string, isUser: boolean, pendingContent = content) => {
        if (gameId && !hasLinkedStudent(gameId)) {
          await saveGuestChatMessage({
            game_id: gameId,
            lesson_id: lessonState.currentLesson,
            message_content: content,
            is_user: isUser,
          });
        } else if (hasCompletedLesson && learningRecordId) {
          await saveChatMessage({
            learning_record_id: learningRecordId,
            student_id: studentId,
            lesson_id: lessonState.currentLesson,
            message_content: content,
            is_user: isUser,
            timestamp: new Date().toISOString(),
            game_id: gameId ?? null,
          });
          if (!isUser) return;
          const questionCountRecord = await getOrCreateQuestionCount({
            learning_record_id: learningRecordId,
            student_id: studentId,
            lesson_id: lessonState.currentLesson,
            game_id: gameId ?? null,
          });
          if (questionCountRecord) await incrementQuestionCount(questionCountRecord.id, gameId);
        } else {
          void chatLog.add({ content: pendingContent, is_user: isUser, timestamp: new Date().toISOString() }, saveAsSent);
        }
      };
      // A picture sent without text is saved as a note that one was sent (the image itself is not stored)
      await recordMessage(newMessage.content, true, newMessage.content || (currentImageUrl ? '（傳送了一張圖片）' : ''));

      const contextMessages = chatMessages.filter(msg => msg.content.trim()).slice(-4).map(msg => ({
        content: msg.content.slice(0, 4_000),
        isUser: msg.isUser
      }));

      const chatContext: ChatContext = {
        context: contextMessages,
        lessonInfo: tutorLessonInfo({
          title: currentLesson?.title,
          description: currentLesson?.description,
          objective: currentLesson?.mission?.objective,
          materials: [
            lessonMarkdown || currentLesson?.content?.replace(/<\/?[a-z][^>]*>/gi, ' '),
            savedTeaching,
          ],
          hasInteractiveMaterial: Boolean(interactiveUrl),
          question: exercisesData[0]?.question,
          discussion,
          solved: hasCompletedLesson && !discussion ? { answer: lessonState.answer.trim(), explanation: currentExplanation } : undefined,
        }, newMessage.content),
        gameId: gameDefinition?.id,
        gameTitle: gameDefinition?.title,
      };
      
      // Gemini now runs server-side (src/app/api/chat) so the API key never
      // reaches the browser - basePath means this must be called as
      // /games/api/chat, not /api/chat. deviceId backs the server's daily
      // anti-abuse cap (see lib/device-id.ts and claim_game_chat_message).
      const chatResponse = await fetch('/games/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: newMessage.content, context: chatContext, image: currentImageUrl || undefined, deviceId: getDeviceId() }),
      });
      const chatData = await chatResponse.json().catch(() => null);
      const aiResponse = tutorReply(chatResponse.ok, chatData);
      await recordMessage(aiResponse, false);

      finishReply(aiResponse);
    } catch (error) {
      console.error('Error getting AI response:', error);
      finishReply('抱歉，我現在無法回應。請稍後再試。');
    }
  };

  // 插入預設問題到輸入框
  const handleInsertPreset = (text: string) => {
    setChatInput(prev => (prev ? prev + '\n' + text : text));
    requestAnimationFrame(() => {
      if (chatInputRef.current) {
        chatInputRef.current.focus({ preventScroll: true });
        chatInputRef.current.style.height = '4rem';
        chatInputRef.current.style.height = `${chatInputRef.current.scrollHeight}px`;
      }
    });
  };

  // Saves one message of the lesson's chat before the lesson is completed (no learning record yet)
  const saveAsSent = async (message: LoggedMessage) => {
    const studentId = localStorage.getItem(storageKey('student_id'));
    if (!studentId) return false;
    const saved = await saveChatMessage({
      learning_record_id: null,
      student_id: studentId,
      lesson_id: lessonState.currentLesson,
      message_content: message.content,
      is_user: message.is_user,
      timestamp: message.timestamp,
      game_id: gameId ?? null,
    });
    return saved !== null;
  };

  // The lesson was completed: tie its chat to the new learning record and count its questions
  const savePendingChatData = async (learningRecordId: string) => {
    try {
      const studentId = localStorage.getItem(storageKey('student_id')) || 'anonymous';
      const lessonId = lessonState.currentLesson;
      await chatLog.complete({
        attach: () => attachLessonChatMessages(learningRecordId, gameId),
        // Not saved as sent (offline, or before the database could take it): saved with the record
        saveWithRecord: message => saveChatMessage({
          learning_record_id: learningRecordId,
          student_id: studentId,
          lesson_id: lessonId,
          message_content: message.content,
          is_user: message.is_user,
          timestamp: message.timestamp,
          game_id: gameId ?? null,
        }),
        countQuestions: async count => {
          const questionCountRecord = await getOrCreateQuestionCount({
            learning_record_id: learningRecordId,
            student_id: studentId,
            lesson_id: lessonId,
            game_id: gameId ?? null,
          });
          if (!questionCountRecord) return;
          for (let i = 0; i < count; i++) await incrementQuestionCount(questionCountRecord.id, gameId);
        },
      });
    } catch (error) {
      console.error('Error saving pending chat data:', error);
    }
  };

  const handleContinue = () => {
    if (isFinalLesson(lessonState.currentLesson)) {
      // 第五關顯示獎勵兌換視窗
      setShowRewardDialog(true);
    } else if (nextLesson) {
      handleNextLesson();
    } else {
      router.push(homeHref);
    }
  };

  const handleRewardClaim = () => {
    const claimCost = gameDefinition?.settings.rewards?.claimCost ?? 50;
    if (lessonState.stars >= claimCost) {
      const updatedProgress = updateLessonProgress(
        lessonState.currentLesson,
        -claimCost,
        0,
        gameId,
        lessons[0]?.lesson_id,
      );
      
      setLessonState(prev => ({
        ...prev,
        stars: updatedProgress.stars
      }));
      
      setShowRewardDialog(false);
      // 導向到問卷連結
      const completionUrl = gameDefinition?.settings.rewards?.completionUrl;
      if (completionUrl) window.location.href = completionUrl;
    }
  };

  // The "直接看解答" button, and a few misses: ask the server for the explanation
  const revealExplanation = async () => {
    if (discussion || exercisesData.length === 0) return;
    const lessonId = lessonState.currentLesson;
    const check = await checkAnswer(lessonId, lessonState.answer, true);
    if (!check) {
      setAnswerCheckFailed(true);
      return;
    }
    if (check.explanation) setCurrentExplanation(check.explanation);
  };

  const askForHelp = (text: string) => {
    setLessonState(previous => ({ ...previous, showChat: true }));
    handleInsertPreset(text);
  };
  const renderAnswer = (final = false) => {
    if (exercisesData.length === 0) return null;
    if (discussion) return <LessonDiscussion response={lessonState.answer} stage={stage} reference={currentExplanation}
      continueLabel={final ? '查看旅程成果' : nextLesson ? '前往下一關' : '返回任務地圖'}
      saving={checkingAnswer} saveFailed={answerCheckFailed}
      onChange={handleAnswerChange} onSubmit={handleAnswerSubmit} onContinue={handleContinue}
      onHint={() => askForHelp('請引導我用教材的資料說明自己的觀點。')} />;
    return <LessonAnswer answer={lessonState.answer} submitted={lessonState.hasSubmitted} correct={lessonState.isCorrect}
      stage={stage} final={final} explanation={!final && currentExplanation ? formatExplanation(currentExplanation) : null}
      completionMessage={currentLesson?.mission?.completionMessage}
      onChange={handleAnswerChange} onSubmit={handleAnswerSubmit} onContinue={handleContinue}
      onRevealAnswer={final ? undefined : () => void revealExplanation()}
      checking={checkingAnswer} checkFailed={answerCheckFailed}
      onHint={() => askForHelp(mentorPrompts[1].prompt)} />;
  };

  // 在組件渲染前確保 Markdown 內容已準備好
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const starsPerLesson = gameDefinition?.settings.rewards?.starsPerLesson ?? 10;
  const xpPerLesson = gameDefinition?.settings.rewards?.xpPerLesson ?? 20;
  const rewardClaimCost = gameDefinition?.settings.rewards?.claimCost ?? 50;

  if (gameLoading) return <GameLoadingShell />;

  if (gameLoadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-gray-900 mb-2">無法載入關卡</h1>
          <p className="text-gray-600">{gameLoadError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="quest-shell lesson-shell" data-quest-template={visualTemplate} data-experience-layout={experience.home.layout} style={gameThemeStyle(gameDefinition?.settings.theme)}>
      <a className="quest-skip" href="#lesson-workspace">跳至任務工作臺</a>
      <header className="quest-header" inert={lessonState.showChat && (compactChat || isExpanded)}>
        <div className="quest-header-inner">
          <Link href={homeHref} aria-label="返回任務基地"><GameBrand game={gameDefinition} legacy={!gameId} /></Link>
          <div className="quest-player-stats"><span>Lv. {lessonState.level}</span><span>{lessonState.exp} XP</span><span><Star size={16} aria-hidden="true" />{lessonState.stars}</span></div>
        </div>
      </header>

      <div className={`quest-workspace lesson-layout ${lessonState.showChat ? 'chat-open' : ''} ${isExpanded && lessonState.showChat ? 'chat-expanded' : ''}`}>
        <main id="lesson-workspace" className="lesson-main" inert={lessonState.showChat && (compactChat || isExpanded)}>
          <div className="lesson-heading">
            <div className="lesson-breadcrumb">
              <Link 
                href={homeHref}
                className="flex items-center gap-2 text-gray-600 hover:text-blue-600 transition-colors"
              >
                <ChevronLeft className="h-4 w-4 md:h-5 md:w-5" />
                <span className="text-sm md:text-base">{experience.lesson.homeLabel}</span>
              </Link>
              <div className="h-4 w-px bg-gray-200" />
              <Badge variant="outline" className="bg-blue-600 text-white border-0 text-sm md:text-base">
                {isIntroLesson(lessonState.currentLesson) ? experience.lesson.introLabel : experience.lesson.levelLabel(lessonNumber)}
              </Badge>
              {wasCompletedOnEntry && <span className="lesson-state is-review">已完成 · 複習中</span>}
              <button ref={chatToggleRef} type="button" className="lesson-ask" onClick={toggleChat} aria-controls="mentor-panel" aria-expanded={lessonState.showChat} aria-label={lessonState.showChat ? `關閉${mentor.name} AI 助教` : `開啟${mentor.name} AI 助教`}><MentorAvatar template={visualTemplate} />{mentor.name} 助教</button>
            </div>
            <h1 className="text-xl md:text-2xl font-bold mb-2">{currentLesson?.title}</h1>

          </div>

          {currentLesson && <MissionBrief lesson={currentLesson} mentorName={mentor.name} storyLabel={experience.lesson.storyLabel} />}
          <Tabs key={`${lessonState.currentLesson}:${showTabs.join(',')}`} ref={tabsRef} defaultValue={showTabs[0]} className="lesson-tabs">
            {showTabs.length > 1 && (
            <TabsList className="lesson-tab-list" style={{ gridTemplateColumns: `repeat(${showTabs.length}, 1fr)` }}>
              {showTabs.map((tab, index) => (
                <TabsTrigger key={tab} value={tab} className="lesson-tab">
                  <span className="lesson-tab-step" aria-hidden="true">{index + 1}</span>
                  {tab === 'practice' ? <><Zap className="w-5 h-5" />{discussion ? '個案討論' : final ? experience.lesson.finalTitle : experience.lesson.practiceTab}</> : tab === 'game' ? <><FileSpreadsheet className="w-5 h-5" />{experience.lesson.interactiveTab}</> : experience.lesson.contentTab}
                </TabsTrigger>
              ))}
            </TabsList>
            )}
            
            {showTabs.includes('content') && (
              <TabsContent value="content">
                <LessonReading loading={contentLoading} title={currentLesson?.title}
                  markdown={lessonMarkdown || (isClient ? currentLesson?.content : undefined)}
                  interactiveUrl={challengeTab !== 'game' ? interactiveUrl : undefined} />
              </TabsContent>
            )}

            {challengeTab && (
              <TabsContent value={challengeTab}>
                <Card className="lesson-challenge-card">
                  <ChallengeHeading final={final} discussion={discussion} stage={stage} stars={intro ? 0 : starsPerLesson} xp={intro ? 0 : xpPerLesson}
                    kicker={final ? experience.lesson.finalKicker : experience.lesson.challengeKicker}
                    title={discussion ? '個案討論' : final ? experience.lesson.finalTitle : experience.lesson.challengeTitle} />
                  <div className="lesson-challenge-body">
                    {challengeTab === 'game' && interactiveUrl && (
                      <>
                        <p className="lesson-interactive-note">{discussion ? '查看互動教材後，在下方寫下你的觀點。' : '查看互動教材後，在下方輸入最終答案。'}</p>
                        <InteractiveMaterial url={interactiveUrl} title={currentLesson?.title} />
                      </>
                    )}
                    <section className="lesson-task" aria-label="任務題目">
                      <h3>這次要解決的問題</h3>
                      {exercisesData.length > 0 ? <LessonMarkdown>{formatExerciseContent(exercisesData[0].question)}</LessonMarkdown> : <p className="lesson-empty">目前尚無可顯示的題目。請先查看學習資料，或聯絡老師確認關卡設定。</p>}
                    </section>
                    {renderAnswer(final)}
                  </div>
                </Card>
              </TabsContent>
            )}
          </Tabs>

          <div className={`lesson-navigation ${intro && !discussion ? 'is-intro' : ''}`}>
            <div>
              {!isIntroLesson(lessonState.currentLesson) && (
                <Button
                  variant="outline"
                  className="flex items-center gap-2 text-sm md:text-base"
                  onClick={handlePrevLesson}
                >
                  <ChevronLeft className="h-4 w-4" />
                  上一關
                </Button>
              )}
            </div>
            {intro && !discussion && (
              <div className="lesson-complete-action">
                <>
                  <div className="lesson-complete-copy">
                    <span>下一步</span>
                    <strong>準備好開始第一個任務了嗎？</strong>
                    <p>{nextLesson ? `完成前導後，將解鎖「${nextLesson.title}」。` : '完成前導後，回到任務地圖繼續探索。'}</p>
                  </div>
                  <Button
                    className="lesson-complete-button"
                    onClick={handlePreludeComplete}
                    aria-label={nextLesson ? `完成前導，前往${nextLesson.title}` : '完成前導課程'}
                  >
                    完成前導，繼續
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                </>
              </div>
            )}
          </div>
        </main>

        {/* Chat stays mounted so closing it preserves the draft and conversation. */}
        <TutorChatPanel panelRef={chatPanelRef} scrollRef={chatScrollRef} threadRef={chatThreadRef}
          inputRef={chatInputRef} fileInputRef={fileInputRef} followChat={followChat}
          open={lessonState.showChat} modal={compactChat || isExpanded} expanded={isExpanded}
          mentor={mentor} template={visualTemplate} messages={chatMessages} prompts={promptOptions}
          input={chatInput} onInputChange={setChatInput}
          imagePreview={imagePreview} onImageSelected={setImagePreview} onCancelImage={handleCancelImage}
          sendDisabled={contentLoading || (!chatInput.trim() && !imagePreview)} onSend={handleSendMessage}
          onInsertPrompt={handleInsertPreset} onToggleExpand={toggleExpand} onClose={toggleChat} />

        {!lessonState.showChat && (
          <button type="button" onClick={toggleChat} className="lesson-chat-launcher" aria-label={`開啟${mentor.name} AI 助教`} aria-controls="mentor-panel">
            <MentorAvatar template={visualTemplate} /><span>問問{mentor.name}</span>
          </button>
        )}
      </div>

      <LessonRewardDialog open={showRewardDialog} onOpenChange={setShowRewardDialog}
        completionMessage={currentLesson?.mission?.completionMessage}
        completedLessons={lessons.filter(item => lessonState.completedLessons.includes(item.lesson_id))}
        completionTime={completionTime} playerRank={playerRank} leaderboardStats={leaderboardStats}
        claimCost={rewardClaimCost} stars={lessonState.stars}
        homeHref={homeHref} homeLabel={experience.lesson.homeLabel} onClaim={handleRewardClaim} />
    </div>
  )
}
