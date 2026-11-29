"use client"

import React, { useState, useEffect, useRef, use, useCallback } from "react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Star, ChevronRight, ChevronLeft, FileSpreadsheet, Trophy, X, Gift, CheckCircle, Image as ImageIcon, Maximize2, Minimize2, Send, Zap } from 'lucide-react'
import { lessons as legacyLessons } from '@/data/lessons'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { State, type ChatMessage } from '@/types/lesson'
import { getProgress, updateLessonProgress, wholeGameTimeKnown } from '@/lib/progress'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { saveLearningRecord, saveLeaderboardEntry, saveGuestPlayStats, getPlayerRank, getLeaderboardStats, supabase, getGeniallyLink, getLessonMarkdownContent } from '@/lib/supabase'
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm'
import { MentorAvatar } from '@/components/MentorAvatar'
import { LessonAnswer, LessonMarkdown, ChallengeHeading } from '@/components/LessonChallenge'
import { initialLessonTab, introMentorPrompts, lessonStage, mentorGreeting, mentorPrompts } from '@/lib/lesson-presentation'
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
import type { GameVisualTemplate } from '@/types/game'
import { experienceForTemplate } from '@/lib/template-experience'
import { GameLoadingShell } from '@/components/GameLoadingShell'
import { remarkTutorLooseStrong } from '@/lib/tutor-markdown'


const ChatMessage = ({ message, isUser, imageUrl, template }: { message: string; isUser: boolean; imageUrl?: string; template: GameVisualTemplate }) => {
  const [isTyping, setIsTyping] = useState(!isUser);
  const [displayedMessage, setDisplayedMessage] = useState('');
  const [isVisible, setIsVisible] = useState(false);
  const messageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsVisible(true);
    if (!isUser) {
      setDisplayedMessage('');
      setIsTyping(true);
      
      if (message) {
        const timer = setTimeout(() => {
          setIsTyping(false);
          setDisplayedMessage(message);
          // 當消息內容更新時滾動到底部
          messageRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 800);
        return () => clearTimeout(timer);
      }
      return () => {};
    } else {
      setIsTyping(false);
      setDisplayedMessage(message);
      // 用戶消息立即滾動到底部
      messageRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [message, isUser]);

  return (
    <div 
      ref={messageRef}
      className={`message-container ${isUser ? 'user' : 'bot'} transition-all duration-300 ease-out ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      }`}
    >
      <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} w-full`}>
        {!isUser && (
          <div className="flex w-full gap-3">
            <div className="flex-shrink-0">
              <div className="lesson-avatar-small">
                <MentorAvatar template={template} className="w-full h-full" />
              </div>
            </div>
            <div className="flex-grow">
              {isTyping ? (
                <div className="typing-indicator p-4 bg-gray-50 rounded-2xl">
                  <div className="flex gap-1">
                    <div className="typing-dot animate-bounce delay-0"></div>
                    <div className="typing-dot animate-bounce delay-150"></div>
                    <div className="typing-dot animate-bounce delay-300"></div>
                  </div>
                </div>
              ) : (
                <div className="chat-bubble bot transition-all duration-300 ease-out">
                  <div className="prose prose-base max-w-none dark:prose-invert markdown-content text-sm md:text-base [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                    {/* 如果有圖片，顯示圖片 */}
                    {imageUrl && (
                      <div className="mb-3">
                        <Image
                          src={imageUrl}
                          alt="Uploaded"
                          width={400}
                          height={300}
                          className="max-w-full rounded-lg"
                        />
                      </div>
                    )}
                    {!displayedMessage.trim() && isUser ? (
                      <span className="text-gray-300">圖片</span>
                    ) : (
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm, remarkTutorLooseStrong]}
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        components={{
                          h1: ({children}: any) => <h1 className="text-xl font-bold mb-4 text-blue-600">{children}</h1>,
                          h2: ({children}: any) => <h2 className="text-lg font-semibold mb-3 mt-6">{children}</h2>,
                          h3: ({children}: any) => <h3 className="text-md font-semibold mb-2 mt-4">{children}</h3>,
                          h4: ({children}: any) => <h4 className="font-medium mb-2 mt-4">{children}</h4>,
                          table: ({ children }: any) => (
                            <div className="overflow-x-auto my-4">
                              <table className="min-w-full border-collapse border border-gray-300">
                                {children}
                              </table>
                            </div>
                          ),
                          th: ({ children }: any) => (
                            <th className="border border-gray-300 bg-gray-100 px-4 py-2 text-left">
                              {children}
                            </th>
                          ),
                          td: ({ children }: any) => (
                            <td className="border border-gray-300 px-4 py-2">
                              {children}
                            </td>
                          ),
                          p: ({ children }: any) => (
                            <p className="mb-4 last:mb-0 whitespace-pre-wrap">
                              {children}
                            </p>
                          ),
                          ul: ({children}: any) => <ul className="list-disc pl-6 mb-4">{children}</ul>,
                          ol: ({children}: any) => <ol className="list-decimal pl-6 mb-4">{children}</ol>,
                          li: ({children}: any) => <li className="mb-1">{children}</li>,
                          blockquote: ({children}: any) => {
                            // 檢查內容是否包含特殊提示標記
                            const childrenArray = React.Children.toArray(children);
                            const firstChild = childrenArray[0];
                            
                            // 類型斷言和類型守衛
                            const isReactElement = (obj: unknown): obj is React.ReactElement => {
                              return obj !== null && typeof obj === 'object' && 'props' in obj;
                            };

                            // 檢查是否為警告提示
                            if (isReactElement(firstChild) && 
                                (firstChild.props as any)?.children) {
                              // 將子元素轉換為字符串，但先確保它是可以toString()的類型
                              const childContent = String((firstChild.props as any).children);
                              if (childContent.includes('⚠️ **Warning:**')) {
                                return (
                                  <div className="bg-amber-50 border-l-4 border-amber-500 p-4 mb-4 rounded-r">
                                    <div className="flex">
                                      <div className="flex-shrink-0 text-amber-500">⚠️</div>
                                      <div className="ml-3 text-amber-700">{children as React.ReactNode}</div>
                                    </div>
                                  </div>
                                );
                              }
                            }
                            
                            // 檢查是否為提示
                            if (isReactElement(firstChild) && 
                                (firstChild.props as any)?.children) {
                              // 將子元素轉換為字符串，但先確保它是可以toString()的類型
                              const childContent = String((firstChild.props as any).children);
                              if (childContent.includes('💡 **Tip:**')) {
                                return (
                                  <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4 rounded-r">
                                    <div className="flex">
                                      <div className="flex-shrink-0 text-blue-500">💡</div>
                                      <div className="ml-3 text-blue-700">{children as React.ReactNode}</div>
                                    </div>
                                  </div>
                                );
                              }
                            }
                            
                            // 檢查是否為注意事項
                            if (isReactElement(firstChild) && 
                                (firstChild.props as any)?.children) {
                              // 將子元素轉換為字符串，但先確保它是可以toString()的類型
                              const childContent = String((firstChild.props as any).children);
                              if (childContent.includes('**Note:**')) {
                                return (
                                  <div className="bg-gray-50 border-l-4 border-gray-500 p-4 mb-4 rounded-r">
                                    <div className="flex">
                                      <div className="ml-3 text-gray-700">{children as React.ReactNode}</div>
                                    </div>
                                  </div>
                                );
                              }
                            }
                            
                            // 默認引用塊樣式
                            return (
                              <blockquote className="border-l-4 border-gray-300 pl-4 py-1 mb-4 italic text-gray-700">
                                {children as React.ReactNode}
                              </blockquote>
                            );
                          },
                          code: ({ children, className }) => {
                            const match = /language-(\w+)/.exec(className || '')
                            if (match) {
                              return (
                                <div className="my-6 border-l-4 border-blue-500">
                                  <pre className="pl-4 py-4 bg-blue-50 overflow-x-auto text-gray-800 font-mono text-sm">
                                    <code className={className}>{children}</code>
                                  </pre>
                                </div>
                              )
                            }
                            return <code className="px-1.5 py-0.5 bg-blue-50 rounded text-blue-600 font-mono text-sm">{children}</code>
                          }
                        }}
                      >
                        {displayedMessage}
                      </ReactMarkdown>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        {isUser && (
          <div className="chat-bubble user">
            {/* 如果用戶訊息有圖片，也顯示圖片 */}
            {imageUrl && (
              <div className="mb-2 max-w-xs md:max-w-sm">
                <Image
                  src={imageUrl}
                  alt="Uploaded"
                  width={300}
                  height={200}
                  className="w-full rounded-lg object-contain"
                />
              </div>
            )}
            {displayedMessage.trim() ? (
              <span className="text-sm md:text-base whitespace-pre-wrap">{displayedMessage}</span>
            ) : imageUrl ? (
              <span className="text-sm md:text-base text-gray-300 italic">圖片</span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};

// 定義聊天上下文介面
interface ChatContext {
  context: Array<{
    content: string;
    isUser: boolean;
  }>;
  lessonInfo: string;
  gameTitle?: string;
  tutorPrompt?: string;
}

// Add table rendering for practice exercises
const formatExerciseContent = (content: string) => {
  // Check if the content contains table-like data with line-separated rows
  if (content.includes('\\n\\n')) {
    // Format table data correctly
    return content
      .split('\\n\\n')
      .map(line => {
        // Process each line to create proper table formatting
        if (line.includes('|')) {
          return line.replace(/\\n/g, '\n');
        }
        return line;
      })
      .join('\n\n');
  }
  // If it looks like a table with pipe separators
  if (content.includes('|')) {
    return content.replace(/\\n/g, '\n');
  }
  
  // Handle numbered lists with line breaks
  let formattedContent = content
    // Replace escaped newlines before numbered items with actual newlines
    .replace(/\\n(\d+)\./g, '\n$1.')
    // Replace all other escaped newlines with actual newlines
    .replace(/\\n/g, '\n')
    // Add a space after numbered bullets if missing
    .replace(/(\d+)\.([\S])/g, '$1. $2');
  
  // Handle special characters and formatting
  formattedContent = formattedContent
    // Format function names with backticks for code style
    .replace(/=([A-Z]+)\(/g, '=`$1(`')
    .replace(/\)/g, '`)');
  
  return formattedContent;
};

// For better explanation formatting in the answer section
const formatExplanation = (explanation: string) => {
  if (!explanation) return '';
  
  // First handle the basic formatting
  let formatted = explanation
    // Replace escaped newlines before numbered items with actual newlines
    .replace(/\\n(\d+)\./g, '\n$1.')
    // Replace all other escaped newlines with actual newlines
    .replace(/\\n/g, '\n')
    // Add space after numbered items if missing
    .replace(/(\d+)\.([\S])/g, '$1. $2');
  
  // Format Excel functions as code
  formatted = formatted
    .replace(/=([A-Z]+)\(([^)]+)\)/g, '`=$1($2)`');
  
  return formatted;
};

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
  const [exercisesData, setExercisesData] = useState<Array<{question: string, answer: string, explanation: string}>>([]);
  const [currentExplanation, setCurrentExplanation] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // 追蹤"檢查答案"的嘗試次數
  const [answerAttempts, setAnswerAttempts] = useState<number>(0);

  // This lesson's AI tutor chat, for a linked student: saved as it is sent and tied to the
  // learning record when the lesson is completed (see lib/chat-log.ts)
  const chatLogRef = useRef<LessonChatLog | null>(null);
  if (!chatLogRef.current) chatLogRef.current = new LessonChatLog();
  const chatLog = chatLogRef.current;

  // 添加 lessonMarkdown 狀態
  const [lessonMarkdown, setLessonMarkdown] = useState<string | null>(null);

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
      const configuredExercises = lessons.find(
        lesson => lesson.lesson_id === currentLessonId,
      )?.practiceExercises;
      let practiceExercises = configuredExercises;

      if (!gameId) {
        const { data, error } = await supabase
          .from('lessons')
          .select('practice_exercises')
          .eq('id', currentLessonId)
          .single();

        if (error) {
          console.error('Error fetching exercises:', error.message || error);
          return;
        }
        practiceExercises = data?.practice_exercises;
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
      
      // Set current lesson state based on progress
      setLessonState(prev => ({
        ...prev,
        currentLesson: currentLessonId,
        stars: progress.stars,
        completedLessons: progress.completedLessons,
        hasSubmitted: isLessonCompleted,
        isCorrect: isLessonCompleted,
        // 僅在切換課程時重置答案，避免輸入時被清空
        answer: prev.currentLesson !== currentLessonId ? "" : prev.answer,
        exp: progress.exp,
        level: progress.level,
        dailyProgress: progress.dailyProgress,
        streak: progress.streak || 1
      }));

      // If lesson was already completed, get the explanation
      if (isLessonCompleted && exercisesData.length > 0) {
        setCurrentExplanation(exercisesData[0].explanation || '');
      }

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

  // Add an extra effect to update explanation when exercises data changes
  useEffect(() => {
    if (lessonState.hasSubmitted && exercisesData.length > 0) {
      setCurrentExplanation(exercisesData[0].explanation || '');
    }
  }, [exercisesData, lessonState.hasSubmitted]);

  // 載入課程時獲取 Genially 連結 - 使用 useEffect 確保只在客戶端執行
  useEffect(() => {
    const fetchGeniallyLink = async () => {
      try {
        if (gameId) {
          const configuredLink = lessons.find(
            lesson => lesson.lesson_id === lessonState.currentLesson,
          )?.geniallyLink;
          setGeniallyLink(configuredLink ?? null);
          return;
        }
        // 從 Supabase 獲取當前課程的 Genially 連結
        const link = await getGeniallyLink(lessonState.currentLesson);
        if (link) {
          setGeniallyLink(link);
          console.log('Fetched Genially link:', link);
        } else {
          setGeniallyLink(null);
          console.log('No Genially link found for lesson');
        }
      } catch (error) {
        console.error('Error fetching Genially link:', error);
        setGeniallyLink(null);
      }
    };
    
    fetchGeniallyLink();
  }, [lessonState.currentLesson, gameId, lessons]);

  // 添加獲取課程 Markdown 內容的函數
  useEffect(() => {
    const fetchLessonMarkdown = async () => {
      setContentLoading(true); // 開始加載時設置為 true
      try {
        if (gameId) {
          const configuredContent = lessons.find(
            lesson => lesson.lesson_id === lessonState.currentLesson,
          )?.markdownContent;
          setLessonMarkdown(configuredContent || null);
          return;
        }
        // 從 Supabase 獲取當前課程的 Markdown 內容
        const markdown = await getLessonMarkdownContent(lessonState.currentLesson);
        if (markdown) {
          setLessonMarkdown(markdown);
          console.log('Fetched lesson markdown content');
        } else {
          setLessonMarkdown(null);
          console.log('No markdown content found for lesson');
        }
      } catch (error) {
        console.error('Error fetching lesson markdown content:', error);
        setLessonMarkdown(null);
      } finally {
        // 無論成功或失敗，都將加載狀態設為 false
        setTimeout(() => {
          setContentLoading(false);
        }, 300); // 短暫延遲確保 DOM 更新
      }
    };
    
    fetchLessonMarkdown();
  }, [lessonState.currentLesson, gameId, lessons]);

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
    const frame = requestAnimationFrame(() => chatInputRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLessonState(previous => ({ ...previous, showChat: false }));
        return;
      }
      if (event.key !== 'Tab' || !(compactChat || isExpanded)) return;
      const elements = Array.from(chatPanelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, input:not([type="file"]), summary, a[href], [tabindex="0"]') || []).filter(element => element.offsetParent !== null);
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
      else fallbackFocus?.focus();
    };
  }, [lessonState.showChat, compactChat, isExpanded]);
  const router = useRouter();

  // 修改獲取當前課程的方式
  const currentLesson = lessons.find(lesson => lesson.lesson_id === lessonState.currentLesson);
  const currentLessonIndex = lessons.findIndex(lesson => lesson.lesson_id === lessonState.currentLesson);
  const nextLesson = currentLessonIndex >= 0 ? lessons[currentLessonIndex + 1] : undefined;
  const promptOptions = isIntroLesson(lessonState.currentLesson) ? introMentorPrompts : mentorPrompts;
  const stage = lessonStage(wasCompletedOnEntry, lessonState.hasSubmitted, lessonState.isCorrect);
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

  const handleAnswerSubmit = async () => {
    if (!exercisesData || exercisesData.length === 0) return;
    
    const userAnswer = lessonState.answer.trim().toLowerCase();
    const correctAnswer = exercisesData[0].answer.trim().toLowerCase();
    
    console.log('User answer:', userAnswer);
    console.log('Correct answer:', correctAnswer);
    
    const isCorrect = userAnswer === correctAnswer;

    // 增加答案提交次數，僅在當前會話中計算
    const newAttemptCount = answerAttempts + 1;
    setAnswerAttempts(newAttemptCount);

    // The full worked answer only shows once the student gets it right, or
    // after REVEAL_EXPLANATION_AFTER_ATTEMPTS misses - showing it on the
    // very first wrong attempt let a student just copy it. Earlier misses
    // fall back to the plain retry feedback in LessonAnswer, which nudges
    // toward "請 AI 提醒方向" instead of handing over the solution. A
    // student can also reveal it early via revealExplanation() (the "顯示
    // 解答" button, shown once they've missed at least once).
    if (!isFinalLesson(lessonState.currentLesson) && (isCorrect || newAttemptCount >= REVEAL_EXPLANATION_AFTER_ATTEMPTS)) {
      setCurrentExplanation(exercisesData[0].explanation || '');
    }

    // Update lesson state
    setLessonState({
      ...lessonState,
      hasSubmitted: true,
      isCorrect,
    });
    
    // Record completion time and update progress (only if correct)
    if (userAnswer === correctAnswer) {
      const now = new Date();
      // 修改時區處理方式，確保儲存為 UTC 時間，讓 Supabase 能正確處理
      const utc8Time = new Date(now.toISOString());
      
      // Get the start time from localStorage
      const startTimeKey = storageKey(`lesson_${lessonState.currentLesson}_start_time`);
      const startTimeStr = localStorage.getItem(startTimeKey);
      
      // Save completion data
      const completionData = {
        lessonId: lessonState.currentLesson,
        completedAt: utc8Time.toISOString(),
      };
      
      // Add completion data to localStorage
      const completions = JSON.parse(localStorage.getItem(storageKey('completions')) || '[]');
      completions.push(completionData);
      localStorage.setItem(storageKey('completions'), JSON.stringify(completions));
      
      // Calculate time spent in seconds
      let timeSpentSeconds = 0;
      if (startTimeStr) {
        // 將帶有時區標記的時間轉換為 Date 物件
        const startTime = new Date(startTimeStr.replace('+08:00', 'Z'));
        timeSpentSeconds = Math.floor((now.getTime() - startTime.getTime()) / 1000);
        
        // Format time for display (MM:SS)
        const minutes = Math.floor(timeSpentSeconds / 60);
        const seconds = timeSpentSeconds % 60;
        const formattedTime = `${minutes}分${seconds}秒`;
        
        // Save completion time for display
        localStorage.setItem(storageKey('completion_time'), formattedTime);
        
        // Save to Supabase
        const studentId = localStorage.getItem(storageKey('student_id')) || 'guest';
        const studentName = localStorage.getItem(storageKey('student_name')) || 'Guest User';
        
        // Get the lesson number for database compatibility
        const lessonNumber = getLessonNumber(lessonState.currentLesson);
        console.log('Mapped lesson ID to number:', lessonState.currentLesson, ' -> ', lessonNumber);
        
        if (!lessonNumber) {
          console.error('Could not map lesson ID to a lesson number');
          // Use a fallback numeric value
          const fallbackLessonNumber = 1;
          console.log('Using fallback lesson number:', fallbackLessonNumber);
          
          // Save learning record to Supabase with fallback number
          const learningRecordResult = await saveLearningRecord({
            student_id: studentId,
            student_name: studentName,
            lesson_id: lessonState.currentLesson, // 使用原始的 lesson_id 代替數字
            started_at: startTimeStr.replace('+08:00', 'Z'), // 轉換為 UTC 時間
            completed_at: utc8Time.toISOString(),
            time_spent_seconds: timeSpentSeconds,
            answer_attempts: newAttemptCount,
            game_id: gameId ?? null,
          });

          // 如果成功儲存學習記錄，則儲存暫存的聊天資料
          if (learningRecordResult && learningRecordResult.length > 0) {
            await savePendingChatData(learningRecordResult[0].id);
          }

          // Guest play (no login code) never reaches learning_records - this
          // is the only place its completion is recorded, anonymously.
          if (gameId) {
            await saveGuestPlayStats({
              game_id: gameId,
              lesson_id: lessonState.currentLesson,
              started_at: startTimeStr.replace('+08:00', 'Z'),
              completed_at: utc8Time.toISOString(),
              time_spent_seconds: timeSpentSeconds,
              answer_attempts: newAttemptCount,
              is_final_lesson: isFinalLesson(lessonState.currentLesson),
            });
          }

          // For level 5 (final level), also save to leaderboard
          if (isFinalLesson(lessonState.currentLesson)) {
            try {
              // 確保 start_time 已設置
              if (!localStorage.getItem(storageKey('start_time'))) {
                // Check if lesson 1 start time exists and use that
                const lesson1StartTime = localStorage.getItem(storageKey(`lesson_${lessons[0]?.lesson_id}_start_time`));
                if (lesson1StartTime) {
                  localStorage.setItem(storageKey('start_time'), lesson1StartTime);
                  console.log('Setting global start_time from lesson 1:', lesson1StartTime);
                } else {
                  // Fallback to current time if no lesson 1 start time
                  const currentTime = new Date();
                  const newGlobalStartTime = new Date(currentTime.getTime() - (currentTime.getTimezoneOffset() * 60000))
                    .toISOString()
                    .replace('Z', '+08:00');
                  localStorage.setItem(storageKey('start_time'), newGlobalStartTime);
                  console.log('Setting default global start_time:', newGlobalStartTime);
                }
              }

              // 計算全部課程總時間
              const globalStartTimeStr = localStorage.getItem(storageKey('start_time'));
              let totalTimeSpentSeconds = timeSpentSeconds; // Default to current lesson time
              
              if (globalStartTimeStr) {
                const globalStartDate = new Date(globalStartTimeStr);
                totalTimeSpentSeconds = Math.floor((now.getTime() - globalStartDate.getTime()) / 1000);
                
                // Format total time for display
                const totalMinutes = Math.floor(totalTimeSpentSeconds / 60);
                const totalSeconds = totalTimeSpentSeconds % 60;
                const totalFormattedTime = `${totalMinutes}分${totalSeconds}秒`;
                
                console.log('Calculated total time:', totalFormattedTime, '(', totalTimeSpentSeconds, 'seconds)');
                
                // Save total completion time for display
                localStorage.setItem(storageKey('completion_time'), totalFormattedTime);
                
                // 使用固定的 50 顆星星，這是完成所有課程後的預期星星數
                const maxStars = gameDefinition?.settings.rewards?.claimCost ?? 50;
                
                console.log('Preparing leaderboard entry with TOTAL time:', {
                  student_id: studentId,
                  student_name: studentName,
                  completion_time_seconds: totalTimeSpentSeconds,
                  completion_time_string: totalFormattedTime,
                  completed_at: utc8Time.toISOString(),
                  stars_earned: maxStars,
                  game_id: gameId ?? null,
                });
                
                // Progress restored from another computer: this clock missed part of the game
                if (wholeGameTimeKnown(gameId)) await saveLeaderboardEntry({
                  student_id: studentId,
                  student_name: studentName,
                  completion_time_seconds: totalTimeSpentSeconds,
                  completion_time_string: totalFormattedTime,
                  completed_at: utc8Time.toISOString(),
                  stars_earned: maxStars,
                  game_id: gameId ?? null,
                });
                
                console.log('Successfully saved to leaderboard');
              } else {
                console.error('Unable to calculate total time: missing global start time');
              }
            } catch (leaderboardError) {
              console.error('Failed to save leaderboard entry:', leaderboardError instanceof Error ? leaderboardError.message : JSON.stringify(leaderboardError));
            }
          }
          return;
        }
        
        // Log data being sent to help with debugging
        console.log('Saving learning record:', {
          student_id: studentId,
          student_name: studentName,
          lesson_id: lessonState.currentLesson, // 使用原始的 lesson_id 而不是數字
          started_at: startTimeStr.replace('+08:00', 'Z'), // 轉換為 UTC 時間
          completed_at: utc8Time.toISOString(),
          time_spent_seconds: timeSpentSeconds,
          answer_attempts: newAttemptCount,
          game_id: gameId ?? null,
        });
        
        // Save learning record to Supabase
        const learningRecordResult = await saveLearningRecord({
          student_id: studentId,
          student_name: studentName,
          lesson_id: lessonState.currentLesson, // 使用原始的 lesson_id 而不是數字
          started_at: startTimeStr.replace('+08:00', 'Z'), // 轉換為 UTC 時間
          completed_at: utc8Time.toISOString(),
          time_spent_seconds: timeSpentSeconds,
          answer_attempts: newAttemptCount,
          game_id: gameId ?? null,
        });

        // 如果成功儲存學習記錄，則儲存暫存的聊天資料
        if (learningRecordResult && learningRecordResult.length > 0) {
          await savePendingChatData(learningRecordResult[0].id);
        }

        // Guest play (no login code) never reaches learning_records - this
        // is the only place its completion is recorded, anonymously.
        if (gameId) {
          await saveGuestPlayStats({
            game_id: gameId,
            lesson_id: lessonState.currentLesson,
            started_at: startTimeStr.replace('+08:00', 'Z'),
            completed_at: utc8Time.toISOString(),
            time_spent_seconds: timeSpentSeconds,
            answer_attempts: newAttemptCount,
            is_final_lesson: isFinalLesson(lessonState.currentLesson),
          });
        }

        // For level 5 (final level), also save to leaderboard
        if (isFinalLesson(lessonState.currentLesson)) {
          try {
            // 確保 start_time 已設置
            if (!localStorage.getItem(storageKey('start_time'))) {
              // Check if lesson 1 start time exists and use that
              const lesson1StartTime = localStorage.getItem(storageKey(`lesson_${lessons[0]?.lesson_id}_start_time`));
              if (lesson1StartTime) {
                localStorage.setItem(storageKey('start_time'), lesson1StartTime);
                console.log('Setting global start_time from lesson 1:', lesson1StartTime);
              } else {
                // Fallback to current time if no lesson 1 start time
                const currentTime = new Date();
                const newGlobalStartTime = new Date(currentTime.toISOString())
                  .toISOString();
                localStorage.setItem(storageKey('start_time'), newGlobalStartTime);
                console.log('Setting default global start_time:', newGlobalStartTime);
              }
            }

            // 計算全部課程總時間
            const globalStartTimeStr = localStorage.getItem(storageKey('start_time'));
            let totalTimeSpentSeconds = timeSpentSeconds; // Default to current lesson time
            
            if (globalStartTimeStr) {
              const globalStartDate = new Date(globalStartTimeStr);
              totalTimeSpentSeconds = Math.floor((now.getTime() - globalStartDate.getTime()) / 1000);
              
              // Format total time for display
              const totalMinutes = Math.floor(totalTimeSpentSeconds / 60);
              const totalSeconds = totalTimeSpentSeconds % 60;
              const totalFormattedTime = `${totalMinutes}分${totalSeconds}秒`;
              
              console.log('Calculated total time:', totalFormattedTime, '(', totalTimeSpentSeconds, 'seconds)');
              
              // Save total completion time for display
              localStorage.setItem(storageKey('completion_time'), totalFormattedTime);
              
              // 使用固定的 50 顆星星，這是完成所有課程後的預期星星數
              const maxStars = gameDefinition?.settings.rewards?.claimCost ?? 50;
              
              console.log('Preparing leaderboard entry with TOTAL time:', {
                student_id: studentId,
                student_name: studentName,
                completion_time_seconds: totalTimeSpentSeconds,
                completion_time_string: totalFormattedTime,
                completed_at: utc8Time.toISOString(),
                stars_earned: maxStars,
                game_id: gameId ?? null,
              });
     
              // Progress restored from another computer: this clock missed part of the game
              if (wholeGameTimeKnown(gameId)) await saveLeaderboardEntry({
                student_id: studentId,
                student_name: studentName,
                completion_time_seconds: totalTimeSpentSeconds,
                completion_time_string: totalFormattedTime,
                completed_at: utc8Time.toISOString(),
                stars_earned: maxStars,
                game_id: gameId ?? null,
              });
              
              console.log('Successfully saved to leaderboard');
            } else {
              console.error('Unable to calculate total time: missing global start time');
            }
          } catch (leaderboardError) {
            console.error('Failed to save leaderboard entry:', leaderboardError instanceof Error ? leaderboardError.message : JSON.stringify(leaderboardError));
          }
        }
      }
      
      // Update lesson progress to add stars. The header reads
      // lessonState.stars/exp/level, not localStorage directly, so without
      // merging the result back in it stayed stuck at its pre-answer value
      // until the next full fetch (e.g. navigating back to the map).
      const updatedProgress = updateLessonProgress(
        lessonState.currentLesson,
        gameDefinition?.settings.rewards?.starsPerLesson ?? 10,
        gameDefinition?.settings.rewards?.xpPerLesson ?? 20,
        gameId,
        lessons[0]?.lesson_id,
      );
      setLessonState(prev => ({
        ...prev,
        stars: updatedProgress.stars,
        exp: updatedProgress.exp,
        level: updatedProgress.level,
      }));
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

  const handleAnswerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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

  // 前導課程（編號 0）僅顯示內容；第 5 關顯示遊戲；其他顯示內容+挑戰
  const lessonNumber = getLessonNumber(lessonState.currentLesson);
  const showTabs = isFinalLesson(lessonState.currentLesson)
    ? ['game']
    : isIntroLesson(lessonState.currentLesson)
      ? ['content']
      : currentLesson?.learningFlow === 'content_first'
        ? ['content', 'practice']
        : ['practice', 'content'];

  const chatEndRef = useRef<HTMLDivElement>(null);

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    // 檢查檔案類型
    if (!file.type.startsWith('image/')) {
      alert('請上傳圖片檔案');
      return;
    }
    
    // 檢查檔案大小 (限制為 5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('圖片大小不能超過 5MB');
      return;
    }
    
    // 將檔案轉為 Data URL
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };
  
  const handleCancelImage = () => {
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async () => {
    const hasContent = chatInput.trim() || imagePreview;
    if (!hasContent) return;

    const newMessage: ChatMessage = {
      id: crypto.randomUUID(),
      content: chatInput.trim(),
      isUser: true,
      timestamp: new Date(),
      imageUrl: imagePreview || undefined
    };
    
    setChatMessages(prev => [...prev, newMessage]);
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
      const hasCompletedLesson = lessonState.hasSubmitted && lessonState.isCorrect;
      let learningRecordId: string | null = null;
      
      // 如果已完成課程，則嘗試獲取現有的learning_record_id
      if (hasCompletedLesson) {
        learningRecordId = await getLearningRecordId(studentId, lessonState.currentLesson, gameId);
      }
      
      // 根據是否為已連結身份的學生，決定如何處理消息
      if (gameId && !hasLinkedStudent(gameId)) {
        // 訪客模式：立即以去識別化方式記錄（不含學生身份），不等待課程完成，
        // 避免訪客的對話因為沒有 learning_record_id 而完全遺失。
        await saveGuestChatMessage({
          game_id: gameId,
          lesson_id: lessonState.currentLesson,
          message_content: newMessage.content,
          is_user: true,
        });
      } else if (hasCompletedLesson && learningRecordId) {
        // 已完成課程且存在 learning_record_id，直接儲存到 Supabase
        await saveChatMessage({
          learning_record_id: learningRecordId,
          student_id: studentId,
          lesson_id: lessonState.currentLesson,
          message_content: newMessage.content,
          is_user: true,
          timestamp: new Date().toISOString(),
          game_id: gameId ?? null,
        });

        // 更新問題計數
        const questionCountRecord = await getOrCreateQuestionCount({
          learning_record_id: learningRecordId,
          student_id: studentId,
          lesson_id: lessonState.currentLesson,
          game_id: gameId ?? null,
        });

        if (questionCountRecord) {
          await incrementQuestionCount(questionCountRecord.id, gameId);
        }
      } else {
        // 未完成課程：立即儲存（尚未連到學習紀錄），完成關卡時再連上
        // A picture sent without text is saved as a note that one was sent (the image itself is not stored)
        const content = newMessage.content || (currentImageUrl ? '（傳送了一張圖片）' : '');
        void chatLog.add({ content, is_user: true, timestamp: new Date().toISOString() }, saveAsSent);
      }
      
      // 立即添加一個空的機器人消息來顯示打字動畫
      const tempBotMessage: ChatMessage = {
        id: crypto.randomUUID(),
        content: '',
        isUser: false,
        timestamp: new Date()
      };
      setChatMessages(prev => [...prev, tempBotMessage]);
      
      // 確保滾動到底部
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      
      // 構建上下文訊息
      const contextMessages = chatMessages.slice(-4).map(msg => ({
        content: msg.content,
        isUser: msg.isUser
      }));
      
      // 增強課程上下文，加入完整課程內容和練習題信息
      let lessonContext = `當前課程：第 ${getLessonNumber(lessonState.currentLesson)} 關 - ${currentLesson?.title}
課程內容：${currentLesson?.description}`;

      // 添加完整課程內容（如果有）
      if (currentLesson?.content) {
        // 移除HTML標籤以獲取純文本內容
        const contentText = currentLesson.content.replace(/<[^>]*>?/gm, ' ').trim();
        lessonContext += `\n\n完整課程內容：${contentText}`;
      }

      // 添加練習題信息（如果有）
      if (exercisesData.length > 0) {
        const currentExercise = exercisesData[0];
        lessonContext += `\n\n當前練習題：${currentExercise.question}`;
        
        // 如果學生已提交答案，也提供正確答案和解釋
        if (lessonState.hasSubmitted) {
          lessonContext += `\n正確答案：${currentExercise.answer}`;
          lessonContext += `\n解釋：${currentExercise.explanation}`;
        }
      }

      const chatContext: ChatContext = {
        context: contextMessages,
        lessonInfo: lessonContext,
        gameTitle: gameDefinition?.title,
        tutorPrompt: gameDefinition?.settings.tutorPrompt,
      };
      
      // Gemini now runs server-side (src/app/api/chat) so the API key never
      // reaches the browser - basePath means this must be called as
      // /games/api/chat, not /api/chat. deviceId backs the server's daily
      // anti-abuse cap (see lib/device-id.ts and claim_game_chat_message).
      const chatResponse = await fetch('/games/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: chatInput, context: chatContext, image: currentImageUrl || undefined, deviceId: getDeviceId() }),
      });
      const chatData = await chatResponse.json().catch(() => null);
      const aiResponse: string = chatResponse.ok
        ? (chatData?.response || '# 系統錯誤\n\n> 抱歉，我現在無法回應。請稍後再試。')
        : chatData?.error === 'DAILY_LIMIT'
          ? '# 今天先休息一下吧！\n\n> 你今天已經問了很多問題，AI 助教明天會繼續在這裡幫你喔！\n\n可以先跟老師或同學討論看看，或是複習一下課程內容。'
          : '# 系統錯誤\n\n> 抱歉，我現在無法回應。請稍後再試。';
      
      // 根據是否為已連結身份的學生，決定如何處理AI回應
      if (gameId && !hasLinkedStudent(gameId)) {
        // 訪客模式：立即以去識別化方式記錄
        await saveGuestChatMessage({
          game_id: gameId,
          lesson_id: lessonState.currentLesson,
          message_content: aiResponse,
          is_user: false,
        });
      } else if (hasCompletedLesson && learningRecordId) {
        // 已完成課程且存在 learning_record_id，直接儲存到 Supabase
        await saveChatMessage({
          learning_record_id: learningRecordId,
          student_id: studentId,
          lesson_id: lessonState.currentLesson,
          message_content: aiResponse,
          is_user: false,
          timestamp: new Date().toISOString(),
          game_id: gameId ?? null,
        });
      } else {
        // 未完成課程：立即儲存（尚未連到學習紀錄），完成關卡時再連上
        void chatLog.add({ content: aiResponse, is_user: false, timestamp: new Date().toISOString() }, saveAsSent);
      }
      
      // 更新機器人的實際回應
      setChatMessages(prev => [
        ...prev.slice(0, -1),
        {
          id: (Date.now() + 1).toString(),
          content: aiResponse,
          isUser: false,
          timestamp: new Date()
        }
      ]);
      
      // 確保在回應後再次滾動到底部
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      
    } catch (error) {
      console.error('Error getting AI response:', error);
      
      setChatMessages(prev => [
        ...prev.slice(0, -1),
        {
          id: (Date.now() + 1).toString(),
          content: '抱歉，我現在無法回應。請稍後再試。',
          isUser: false,
          timestamp: new Date()
        }
      ]);

      // 錯誤時也要滾動到底部
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  // 插入預設問題到輸入框
  const handleInsertPreset = (text: string) => {
    setChatInput(prev => (prev ? prev + '\n' + text : text));
    requestAnimationFrame(() => {
      if (chatInputRef.current) {
        chatInputRef.current.focus();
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
    } else {
      // 前四關直接進入下一關
      handleNextLesson();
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

  const revealExplanation = () => {
    if (exercisesData.length > 0) setCurrentExplanation(exercisesData[0].explanation || '');
  };

  const renderAnswer = (final = false) => exercisesData.length > 0 ? (
    <LessonAnswer answer={lessonState.answer} submitted={lessonState.hasSubmitted} correct={lessonState.isCorrect}
      stage={stage} final={final} explanation={!final && currentExplanation ? formatExplanation(currentExplanation) : null}
      completionMessage={currentLesson?.mission?.completionMessage}
      onChange={handleAnswerChange} onSubmit={handleAnswerSubmit} onContinue={handleContinue}
      onRevealAnswer={final ? undefined : revealExplanation}
      onHint={() => { setLessonState(previous => ({ ...previous, showChat: true })); handleInsertPreset(mentorPrompts[1].prompt); }} />
  ) : null;

  // 添加 geniallyLink 狀態來存儲連結
  const [geniallyLink, setGeniallyLink] = useState<string | null>(null);

  // 在組件渲染前確保 Markdown 內容已準備好
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  // 增加內容加載狀態
  const [contentLoading, setContentLoading] = useState(true);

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
          <Tabs key={lessonState.currentLesson + (currentLesson?.role || "")} ref={tabsRef} defaultValue={initialLessonTab(isIntroLesson(lessonState.currentLesson), isFinalLesson(lessonState.currentLesson), currentLesson?.learningFlow)} className="lesson-tabs">
            {!isIntroLesson(lessonState.currentLesson) && (
            <TabsList className="lesson-tab-list" style={{ gridTemplateColumns: `repeat(${showTabs.length}, 1fr)` }}>
              {showTabs.map((tab, index) => (
                <TabsTrigger key={tab} value={tab} className="lesson-tab">
                  <span className="lesson-tab-step" aria-hidden="true">{index + 1}</span>
                  {tab === 'practice' ? <><Zap className="w-5 h-5" />{experience.lesson.practiceTab}</> : tab === 'game' ? <><FileSpreadsheet className="w-5 h-5" />{experience.lesson.interactiveTab}</> : experience.lesson.contentTab}
                </TabsTrigger>
              ))}
            </TabsList>
            )}
            
            {showTabs.includes('content') && (
              <TabsContent value="content">
                <Card className="lesson-content-card bg-white rounded-2xl shadow-sm border border-gray-100">
                  <div className="bg-gray-900 text-white p-4 rounded-t-2xl">
                    <h2 className="text-lg md:text-xl font-semibold">課程內容</h2>
                  </div>
                  <div className="p-6">
                    {contentLoading ? (
                      // 顯示加載骨架屏，完全替代內容直到加載完成
                      <div className="animate-pulse space-y-4">
                        <div className="h-6 bg-gray-200 rounded w-3/4"></div>
                        <div className="h-4 bg-gray-200 rounded w-5/6"></div>
                        <div className="h-4 bg-gray-200 rounded w-2/3"></div>
                        <div className="space-y-2">
                          <div className="h-4 bg-gray-200 rounded w-4/5"></div>
                          <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                          <div className="h-4 bg-gray-200 rounded w-5/6"></div>
                        </div>
                        <div className="h-32 bg-gray-200 rounded"></div>
                      </div>
                    ) : (
                      <div className="prose max-w-none">
                        {lessonMarkdown || (isClient && currentLesson?.content) ? (
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            components={{
                              h1: ({children}: any) => <h1 className="text-3xl font-bold mb-6 text-blue-600">{children}</h1>,
                              h2: ({children}: any) => <h2 className="text-2xl font-semibold mb-4 mt-8 text-blue-600">{children}</h2>,
                              h3: ({children}: any) => <h3 className="text-xl font-semibold mb-3 mt-6">{children}</h3>,
                              h4: ({children}: any) => <h4 className="text-lg font-medium mb-2 mt-4">{children}</h4>,
                              table: ({ children }: any) => (
                                <div className="overflow-x-auto my-4">
                                  <table className="min-w-full border-collapse border border-gray-300">
                                    {children}
                                  </table>
                                </div>
                              ),
                              th: ({ children }: any) => (
                                <th className="border border-gray-300 bg-gray-100 px-4 py-2 text-left">
                                  {children}
                                </th>
                              ),
                              td: ({ children }: any) => (
                                <td className="border border-gray-300 px-4 py-2">
                                  {children}
                                </td>
                              ),
                              p: ({ children }: any) => (
                                <p className="mb-4 last:mb-0 whitespace-pre-wrap">
                                  {children}
                                </p>
                              ),
                              ul: ({children}: any) => <ul className="list-disc pl-6 mb-4">{children}</ul>,
                              ol: ({children}: any) => <ol className="list-decimal pl-6 mb-4">{children}</ol>,
                              li: ({children}: any) => <li className="mb-1">{children}</li>,
                              blockquote: ({children}: any) => {
                                // 檢查內容是否包含特殊提示標記
                                const childrenArray = React.Children.toArray(children);
                                const firstChild = childrenArray[0];
                                
                                // 類型斷言和類型守衛
                                const isReactElement = (obj: unknown): obj is React.ReactElement => {
                                  return obj !== null && typeof obj === 'object' && 'props' in obj;
                                };

                                // 檢查是否為警告提示
                                if (isReactElement(firstChild) && 
                                    (firstChild.props as any)?.children) {
                                  // 將子元素轉換為字符串，但先確保它是可以toString()的類型
                                  const childContent = String((firstChild.props as any).children);
                                  if (childContent.includes('⚠️ **Warning:**')) {
                                    return (
                                      <div className="bg-amber-50 border-l-4 border-amber-500 p-4 mb-4 rounded-r">
                                        <div className="flex">
                                          <div className="flex-shrink-0 text-amber-500">⚠️</div>
                                          <div className="ml-3 text-amber-700">{children as React.ReactNode}</div>
                                        </div>
                                      </div>
                                    );
                                  }
                                }
                                
                                // 檢查是否為提示
                                if (isReactElement(firstChild) && 
                                    (firstChild.props as any)?.children) {
                                  // 將子元素轉換為字符串，但先確保它是可以toString()的類型
                                  const childContent = String((firstChild.props as any).children);
                                  if (childContent.includes('💡 **Tip:**')) {
                                    return (
                                      <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4 rounded-r">
                                        <div className="flex">
                                          <div className="flex-shrink-0 text-blue-500">💡</div>
                                          <div className="ml-3 text-blue-700">{children as React.ReactNode}</div>
                                        </div>
                                      </div>
                                    );
                                  }
                                }
                                
                                // 檢查是否為注意事項
                                if (isReactElement(firstChild) && 
                                    (firstChild.props as any)?.children) {
                                  // 將子元素轉換為字符串，但先確保它是可以toString()的類型
                                  const childContent = String((firstChild.props as any).children);
                                  if (childContent.includes('**Note:**')) {
                                    return (
                                      <div className="bg-gray-50 border-l-4 border-gray-500 p-4 mb-4 rounded-r">
                                        <div className="flex">
                                          <div className="ml-3 text-gray-700">{children as React.ReactNode}</div>
                                        </div>
                                      </div>
                                    );
                                  }
                                }
                                
                                // 默認引用塊樣式
                                return (
                                  <blockquote className="border-l-4 border-gray-300 pl-4 py-1 mb-4 italic text-gray-700">
                                    {children as React.ReactNode}
                                  </blockquote>
                                );
                              },
                            code: ({ children, className }) => {
                              const match = /language-(\w+)/.exec(className || '')
                              if (match) {
                                return (
                                  <div className="my-6 border-l-4 border-blue-500">
                                    <pre className="pl-4 py-4 bg-blue-50 overflow-x-auto text-gray-800 font-mono text-sm">
                                      <code className={className}>{children}</code>
                                    </pre>
                                  </div>
                                )
                              }
                              return <code className="px-1.5 py-0.5 bg-blue-50 rounded text-blue-600 font-mono text-sm">{children}</code>
                            }
                            }}
                          >
                            {/* Older lessons only have teaching_content (a plain teacher-authored
                                textarea, not HTML) and no markdown_content yet - fall back to
                                rendering it through the same markdown pipeline rather than
                                dangerouslySetInnerHTML, since that field is publicly readable by
                                anon and was never sanitized as HTML input. */}
                            {lessonMarkdown || currentLesson?.content || ''}
                          </ReactMarkdown>
                        ) : (
                          <p>課程內容加載失敗，請刷新頁面重試。</p>
                        )}
                      </div>
                    )}
                    
                    <div className="mt-8 border-t pt-8">
                      <h3 className="text-xl font-semibold mb-4">互動教學</h3>
                      {geniallyLink ? (
                        <div style={{width: '100%', margin: '0 auto', maxWidth: '1200px'}}>
                          <div style={{position: 'relative', paddingBottom: '56.25%', paddingTop: 0, height: 0}}>
                            <iframe 
                              title={currentLesson?.title ?? 'Interactive learning game'}
                              style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                border: 'none'
                              }}
                              src={geniallyLink}
                              allowFullScreen={true}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 bg-gray-50 rounded-lg text-center text-gray-500">
                          互動教學內容正在加載中...
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              </TabsContent>
            )}
            
            {showTabs.includes('practice') && (
              <TabsContent value="practice">
                <Card className="lesson-challenge-card">
                  <ChallengeHeading stage={stage} stars={starsPerLesson} xp={xpPerLesson} kicker={experience.lesson.challengeKicker} title={experience.lesson.challengeTitle} />
                  <div className="lesson-challenge-body">
                    <section className="lesson-task" aria-label="任務題目">
                      <h3>這次要解決的問題</h3>
                      {exercisesData.length > 0 ? <LessonMarkdown>{formatExerciseContent(exercisesData[0].question)}</LessonMarkdown> : <p className="lesson-empty">目前尚無可顯示的題目。請先查看學習資料，或聯絡老師確認關卡設定。</p>}
                    </section>
                    {renderAnswer()}
                  </div>
                </Card>
              </TabsContent>
            )}

            {showTabs.includes('game') && (
            <TabsContent value="game">
              <Card className="lesson-challenge-card">
                <ChallengeHeading final stage={stage} stars={starsPerLesson} xp={xpPerLesson} kicker={experience.lesson.finalKicker} title={experience.lesson.finalTitle} />
                <div className="lesson-challenge-body">
                  <p className="lesson-interactive-note">完成互動教材後，在下方輸入最終答案。觀看教材不會自動通關。</p>

                  {/* 遊戲區塊 */}
                  <div className="lesson-interactive">
                    <div style={{width: '100%', margin: '0 auto', maxWidth: '1200px'}}>
                      <div style={{position: 'relative', paddingBottom: '56.25%', paddingTop: 0, height: 0}}>
                        {geniallyLink ? (
                          <iframe 
                            title={currentLesson?.title ?? 'Interactive learning game'}
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              width: '100%',
                              height: '100%',
                              border: 'none'
                            }}
                            src={geniallyLink}
                            allowFullScreen={true}
                          />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center bg-gray-100 rounded-lg">
                            <p className="text-gray-500">遊戲內容正在加載中...</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 答案輸入區塊 */}
                  {renderAnswer(true)}
                </div>
              </Card>
            </TabsContent>
            )}
          </Tabs>

          <div className={`lesson-navigation ${isIntroLesson(lessonState.currentLesson) ? 'is-intro' : ''}`}>
            <div>
              {isIntroLesson(lessonState.currentLesson) ? null : (
                getPrevLessonId(lessonState.currentLesson) ? (
                  <Button 
                    variant="outline" 
                    className="flex items-center gap-2 text-sm md:text-base"
                    onClick={handlePrevLesson}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    上一關
                  </Button>
                ) : (
                  <Button 
                    variant="outline" 
                    className="flex items-center gap-2 text-sm md:text-base"
                    onClick={handlePrevLesson}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    上一關
                  </Button>
                )
              )}
            </div>
            {isIntroLesson(lessonState.currentLesson) && (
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
        <div ref={chatPanelRef} id="mentor-panel" role={compactChat || isExpanded ? 'dialog' : 'complementary'}
          aria-modal={lessonState.showChat && (compactChat || isExpanded) ? true : undefined}
          aria-label={`${mentor.name} AI 助教`} inert={!lessonState.showChat} aria-hidden={!lessonState.showChat}
          className={`lesson-chat ${lessonState.showChat ? 'is-open' : ''}`}>
          <div className="h-full flex flex-col">
            <div className="lesson-chat-header">
              <div className="flex items-center gap-3">
                <div className="lesson-avatar-large">
                  <MentorAvatar template={visualTemplate} className="w-full h-full" />
                </div>
                <div>
                  <h2 className="font-semibold text-gray-900 text-lg">{mentor.name} · {mentor.role}</h2>
                  <p className="text-sm text-gray-500">{mentor.tagline}</p>
                </div>
              </div>
              <div className="lesson-chat-header-actions">
                <Button 
                  variant="ghost" 
                  onClick={toggleExpand}
                  aria-label={isExpanded ? '縮小 AI 助教面板' : '展開 AI 助教面板'}
                  title={isExpanded ? '縮小 AI 助教面板' : '展開 AI 助教面板'}
                  className="lesson-chat-control lesson-chat-expand-button"
                >
                  {isExpanded ? (
                    <Minimize2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isExpanded ? '縮小' : '展開'}</span>
                </Button>
                <Button 
                  variant="ghost" 
                  size="icon"
                  onClick={toggleChat}
                  aria-label="關閉 AI 助教"
                  title="關閉 AI 助教"
                  className="lesson-chat-control lesson-chat-close-button"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <ScrollArea className="lesson-chat-scroll flex-1 min-h-0">
              <div className="lesson-chat-thread mx-auto space-y-5">
                <details className="lesson-chat-help"><summary>如何使用 AI 助教？</summary><p>可以詢問題目條件、解題方向，或上傳截圖。AI 回覆可能有誤，請對照老師教材；最後仍需自行作答。快捷按鈕只填入提問，不會自動發送。</p></details>
                {chatMessages.map((message) => (
                  <ChatMessage
                    key={message.id}
                    message={message.content}
                    isUser={message.isUser}
                    imageUrl={message.imageUrl}
                    template={visualTemplate}
                  />
                ))}
                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            <div className="lesson-chat-composer">
              {/* 圖片預覽區域 */}
              {imagePreview && (
                  <div className="max-w-3xl mx-auto mb-4 relative">
                    <div className="border rounded-xl p-2 overflow-hidden">
                      <Image 
                        src={imagePreview} 
                        alt="Preview" 
                        width={400}
                        height={200}
                        className="max-h-48 rounded mx-auto object-contain"
                      />
                    <button 
                      type="button"
                      aria-label="移除待上傳圖片"
                      onClick={handleCancelImage}
                      className="absolute top-2 right-2 bg-gray-800 bg-opacity-50 text-white rounded-full p-1 hover:bg-opacity-70"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
              
              <div className="lesson-prompt-buttons" aria-label="提問方向">
                {promptOptions.map(item => <button key={item.label} type="button" onClick={() => handleInsertPreset(item.prompt)} title={item.prompt}>{item.label}</button>)}
              </div>

              <div className="lesson-message-input">
                {/* 圖片上傳按鈕 */}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  ref={fileInputRef}
                  className="hidden"
                  id="image-upload"
                />
                {/* 文字輸入框 */}
                <textarea
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  ref={chatInputRef}
                  onInput={(e) => {
                    e.currentTarget.style.height = 'auto';
                    e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      handleSendMessage();
                      e.preventDefault();
                    }
                  }}
                  onPaste={(e) => {
                    const items = e.clipboardData?.items;
                    if (items) {
                      for (let i = 0; i < items.length; i++) {
                        if (items[i].type.indexOf('image') !== -1) {
                          const blob = items[i].getAsFile();
                          if (blob) {
                            // 檢查檔案大小
                            if (blob.size > 5 * 1024 * 1024) {
                              alert('圖片大小不能超過 5MB');
                              return;
                            }
                            
                            // 將檔案轉為 Data URL
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setImagePreview(reader.result as string);
                            };
                            reader.readAsDataURL(blob);
                            
                            // 防止將圖片內容粘貼為文本
                            e.preventDefault();
                            break;
                          }
                        }
                      }
                    }
                  }}
                  aria-label={`給${mentor.name}的問題`}
                  placeholder={`告訴${mentor.name}，你卡在哪一步…`}
                  className="lesson-chat-textarea"
                />

                <div className="lesson-composer-actions">
                  <button type="button" aria-label={`上傳圖片給${mentor.name} AI 助教`} onClick={() => fileInputRef.current?.click()} className="lesson-upload-button">
                    <ImageIcon className="h-4 w-4" />
                    <span>加入圖片</span>
                  </button>
                  <span className="lesson-composer-hint">Enter 發送 · Shift + Enter 換行</span>
                  <Button
                    type="button"
                    onClick={handleSendMessage}
                    className="lesson-send-button"
                    disabled={!chatInput.trim() && !imagePreview}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>發送</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {!lessonState.showChat && (
          <button type="button" onClick={toggleChat} className="lesson-chat-launcher" aria-label={`開啟${mentor.name} AI 助教`} aria-controls="mentor-panel">
            <MentorAvatar template={visualTemplate} /><span>問問{mentor.name}</span>
          </button>
        )}
      </div>

      {/* 獎勵兌換視窗 */}
      <Dialog open={showRewardDialog} onOpenChange={setShowRewardDialog}>
        <DialogContent className="sm:max-w-[560px] max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Gift className="h-6 w-6 text-[#FF9900]" />
              學習旅程成果
            </DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-4 text-base text-muted-foreground">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                  <p className="font-semibold text-emerald-900">每一步探索，都留下了足跡。</p>
                  <p className="mt-2 text-sm text-slate-600">{currentLesson?.mission?.completionMessage || '本次任務已完成。回顧這些課程，試著說明你使用過的方法。'}</p>
                  <ul className="quest-result-list">{lessons.filter(item => lessonState.completedLessons.includes(item.lesson_id)).map(item => <li key={item.lesson_id}><CheckCircle size={16} /><span>{item.title}</span></li>)}</ul>
                  <p className="mt-3 text-xs text-slate-500">以上為課程完成紀錄，不等同於獨立技能評量。</p>
                </div>
                {completionTime && (
                  <details className="space-y-2"><summary className="cursor-pointer text-sm text-slate-600">查看時間紀錄（不代表學習能力）</summary>
                    <div className="flex items-center gap-2">
                      <span className="text-[#2B4EFF] font-semibold">
                        完成時間：{completionTime}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#F5F7FF] rounded-lg">
                        <Trophy className="h-4 w-4 text-[#2B4EFF]" />
                        <span className="text-sm font-medium text-[#2B4EFF]">
                          第 {playerRank || '...'} 名
                        </span>
                      </span>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-xl space-y-3">
                      <h3 className="font-semibold text-gray-900">完成時間排行榜</h3>
                      <div className="grid grid-cols-3 gap-4">
                        <div className="text-center">
                          <div className="text-sm text-gray-500">參與人數</div>
                          <div className="font-bold text-[#2B4EFF]">{leaderboardStats.total_participants}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-sm text-gray-500">最快紀錄</div>
                          <div className="font-bold text-[#58CC02]">{leaderboardStats.fastest_time}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-sm text-gray-500">平均時間</div>
                          <div className="font-bold text-[#FF9900]">{leaderboardStats.average_time}</div>
                        </div>
                      </div>
                    </div>
                  </details>
                )}
                <div>您可以使用 {rewardClaimCost} 顆星星兌換特別獎勵。</div>
              </div>
            </DialogDescription>
          </DialogHeader>
          <Link href={homeHref} className="quest-button">{experience.lesson.homeLabel}</Link>
          <div className="p-6">
            <div className="space-y-6">
              <div className="flex items-center justify-between p-4 bg-[#FFF5E5] rounded-xl">
                <div className="flex items-center gap-2">
                  <Star className="h-5 w-5 text-[#FF9900] fill-[#FF9900]" />
                  <span className="font-semibold">所需星星</span>
                </div>
                <span className="text-lg font-bold text-[#FF9900]">{rewardClaimCost}</span>
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                <div className="flex items-center gap-2">
                  <Star className="h-5 w-5 text-[#FF9900] fill-[#FF9900]" />
                  <span className="font-semibold">您的星星</span>
                </div>
                <span className="text-lg font-bold text-[#FF9900]">{lessonState.stars}</span>
              </div>
              <Button
                onClick={handleRewardClaim}
                disabled={lessonState.stars < rewardClaimCost}
                className={`w-full py-4 text-lg font-semibold rounded-xl transition-transform hover:scale-105 
                  ${lessonState.stars >= rewardClaimCost
                    ? 'bg-[#FF9900] hover:bg-[#E68A00]' 
                    : 'bg-gray-300'
                  } text-white`}
              >
                {lessonState.stars >= rewardClaimCost ? '兌換獎勵' : '星星不足'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
