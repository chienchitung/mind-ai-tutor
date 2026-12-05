'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, type DataTableFeatures } from '@/components/ui/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, BarChart2, Clock, Calendar, Loader2, MessageSquare, Printer } from 'lucide-react';
import { StudentSelector } from './components/StudentSelector';
import { GameSelector, ALL_GAMES, UNCLASSIFIED_GAME } from './components/GameSelector';
import { ClassroomSelector, ALL_CLASSROOMS, UNGROUPED_STUDENTS } from './components/ClassroomSelector';
import { TimeSpentChart } from './components/TimeSpentChart';
import { CompletionRateChart } from './components/CompletionRateChart';
import { ClassRouteCard } from './components/ClassRouteCard';
import { introLessonIds, studentCompletion, withPlayableLessons } from './lib/class-progress';
import { LearningTimeline } from './components/LearningTimeline';
import { ExportButton } from './components/ExportButton';
import { DateRangeSelector, dateRangeLabel } from './components/DateRangeSelector';
import { filterByDateRange, type DateRange } from './lib/date-range';
import { mergeReportStudents, type ReportStudent } from './lib/report-students';
import { conversationDigest, filterChatMessages, groupChatSessions, type ChatMessage } from './lib/chat-insights';
import { ChatInsights } from './components/ChatInsights';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { useTranslation } from '@/lib/translations';
import { AIAnalysisReport } from './components/AIAnalysisReport';
import { AIInteractionChart } from './components/AIInteractionChart';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageLoader } from '@/components/ui/page-state';

// Define LearningRecord type based on the Supabase schema
interface LearningRecord {
  id: number;
  student_id: string;
  student_name: string;
  lesson_id: number;
  started_at?: string;
  completed_at?: string | null;
  time_spent_seconds?: number;
  // Add field names from the database view
  started_at_taipei?: string;
  completed_at_taipei?: string;
  // Other alternative field names
  start_time?: string;
  end_time?: string;
  duration?: number;
  // Which digital game this record came from (resolved from lesson_id server-side); null
  // means the lesson_id didn't match any known game.
  game_id?: string | null;
  discussion_response?: string | null;
}

// Define aggregated stats type
interface LearningStats {
  totalRecords: number;
  totalTimeSpent: number;
  averageTimePerLesson: number;
  completedLessons: number;
  completionRate: number;
  lastActive: string | null;
  totalQuestionCount: number;
  averageQuestionsPerLesson: number;
}

// Add new interface for lesson data
interface Lesson {
  id: string;
  title: string;
  metadata?: { game_role?: string } | null;
}

// Add new interface for question counts
interface QuestionCount {
  learning_record_id?: string | null;
  lesson_id: string;
  question_count: number;
  game_id?: string | null;
}

export default function ReportsPage() {
  const [chartView, setChartView] = useState('time-spent');
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [selectedGame, setSelectedGame] = useState<string>(ALL_GAMES);
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [selectedClassroom, setSelectedClassroom] = useState<string>(ALL_CLASSROOMS);
  const [students, setStudents] = useState<ReportStudent[]>([]);
  const [classrooms, setClassrooms] = useState<{ id: string; name: string; studyArm?: string | null; status?: 'active' | 'archived' }[]>([]);
  const [classMemberships, setClassMemberships] = useState<{ classroomId: string; studentId: string }[]>([]);
  const [games, setGames] = useState<{ id: string; title: string; lesson_ids?: string[] | null; settings?: { lessonOverrides?: Record<string, { role?: string }> } | null }[]>([]);
  const [learningRecords, setLearningRecords] = useState<LearningRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [recordsError, setRecordsError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Set when printing starts rather than at render, so server and client
  // render the same markup (a render-time timestamp breaks hydration).
  const [printedAt, setPrintedAt] = useState('');
  // Add state for lessons
  const [lessons, setLessons] = useState<Lesson[]>([]);
  // Each game's lessons as students get them (from the game's manifest), by game id
  const [manifestLessons, setManifestLessons] = useState<Map<string, { id: string; title: string }[]>>(new Map());
  const [questionCounts, setQuestionCounts] = useState<QuestionCount[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatError, setChatError] = useState(false);
  const { language } = useLanguage();
  const { t } = useTranslation(language);

  // Fetch the current teacher's digital games, used to label/group records by
  // which game they came from (learning_records.game_id is resolved server-side
  // from lesson_id, see the game_id backfill migration).
  useEffect(() => {
    const fetchGames = async () => {
      try {
        const { supabase } = await import('../../lib/supabase');
        const supabaseClient = supabase();

        const { data, error } = await supabaseClient
          .from('digital_games')
          .select('id, title, lesson_ids, settings');

        if (error) {
          console.error('Error fetching digital games:', error);
          return;
        }

        setGames((data || []) as typeof games);
      } catch (error) {
        console.error('Error in fetchGames:', error);
      }
    };

    fetchGames();
  }, []);

  // The lessons each game really plays, through the same function the game uses. The teacher's
  // own lesson list can't tell: a lesson may have been deleted (the game skips it), or belong to
  // a teammate whose lessons this viewer can't read (the game still plays it).
  useEffect(() => {
    if (!games.length) return;
    let cancelled = false;
    void (async () => {
      const { supabase } = await import('../../lib/supabase');
      const client = supabase() as any;
      const entries = await Promise.all(games.map(async game => {
        const { data, error } = await client.rpc('get_public_game_manifest', { p_game_id: game.id });
        // Inactive games have no manifest, and a failed lookup proves nothing: keep the game's list
        if (error || !data || !Array.isArray(data.lessons)) return null;
        const lessons = (data.lessons as { id: string; title?: string }[]).map(lesson => ({ id: String(lesson.id), title: lesson.title ?? '' }));
        return [game.id, lessons] as const;
      }));
      if (!cancelled) setManifestLessons(new Map(entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null)));
    })().catch(error => console.error('Error loading game manifests:', error));
    return () => { cancelled = true; };
  }, [games]);

  useEffect(() => {
    const fetchClassrooms = async () => {
      try {
        const { supabase } = await import('../../lib/supabase');
        const client = supabase() as any;
        const [classesResult, membersResult] = await Promise.all([
          client.from('classrooms').select('id, name, study_arm, status').order('name'),
          // Keep former members in historical class reports. Excluding students
          // after they leave would bias experiment results through attrition.
          client.from('classroom_students').select('classroom_id, student_id, left_at'),
        ]);
        if (classesResult.error) throw classesResult.error;
        if (membersResult.error) throw membersResult.error;
        setClassrooms((classesResult.data || []).map((item: any) => ({
          id: item.id,
          name: item.name,
          studyArm: item.study_arm,
          status: item.status,
        })));
        setClassMemberships((membersResult.data || []).map((item: any) => ({
          classroomId: item.classroom_id,
          studentId: item.student_id,
        })));
      } catch (error) {
        console.error('Error fetching classrooms:', error);
      }
    };
    void fetchClassrooms();
  }, []);

  const scopedStudents = useMemo(() => {
    if (selectedClassroom === ALL_CLASSROOMS) return students;
    const groupedStudentIds = new Set(classMemberships.map(item => item.studentId));
    if (selectedClassroom === UNGROUPED_STUDENTS) {
      return students.filter(student => !groupedStudentIds.has(student.id));
    }
    const memberIds = new Set(classMemberships
      .filter(item => item.classroomId === selectedClassroom)
      .map(item => item.studentId));
    return students.filter(student => memberIds.has(student.id));
  }, [students, classMemberships, selectedClassroom]);

  useEffect(() => {
    if (!scopedStudents.some(student => student.id === selectedStudent)) {
      setSelectedStudent(scopedStudents[0]?.id ?? null);
    }
  }, [scopedStudents, selectedStudent]);

  // Fetch students list
  useEffect(() => {
    const fetchStudents = async () => {
      try {
        // 動態導入 supabase 函數
        const { supabase } = await import('../../lib/supabase');
        const supabaseClient = supabase();

        // Use the protected teacher roster for real display names. The public
        // game verifier only returns a masked name to account-free learners.
        // Older records written before roster login codes have no
        // student_ref_id and no roster row - list those learners as guests.
        const [rosterResult, unlinkedResult] = await Promise.all([
          supabaseClient.from('students').select('id, name').order('name'),
          (supabaseClient as any)
            .from('learning_records_view')
            .select('student_id, student_name')
            .is('student_ref_id', null),
        ]);

        if (rosterResult.error) {
          console.error('Error fetching students:', rosterResult.error);
          return;
        }
        if (unlinkedResult.error) {
          console.error('Error fetching guest learners:', unlinkedResult.error);
        }

        const reportStudents = mergeReportStudents(
          rosterResult.data || [],
          unlinkedResult.error ? [] : unlinkedResult.data || [],
        );
        setStudents(reportStudents);

        // Auto-select first student if available
        if (reportStudents.length > 0 && !selectedStudent) {
          setSelectedStudent(reportStudents[0].id);
        }
      } catch (error) {
        console.error('Error in fetchStudents:', error);
      }
    };

    fetchStudents();
  }, []);

  // Add a new effect to fetch lessons data
  useEffect(() => {
    const fetchLessons = async () => {
      try {
        // 動態導入 supabase 函數
        const { supabase } = await import('../../lib/supabase');
        const supabaseClient = supabase();

        const { data, error } = await supabaseClient
          .from('lessons')
          .select('id, title, metadata');

        if (error) {
          console.error('Error fetching lessons:', error);
          return;
        }

        setLessons((data || []) as Lesson[]);
      } catch (error) {
        console.error('Error in fetchLessons:', error);
      }
    };

    fetchLessons();
  }, []);

  useEffect(() => {
    const stamp = () => setPrintedAt(new Date().toLocaleString(language === 'zh-TW' ? 'zh-TW' : 'en-US'));
    window.addEventListener('beforeprint', stamp);
    return () => window.removeEventListener('beforeprint', stamp);
  }, [language]);

  // Fetch learning records when student is selected
  useEffect(() => {
    if (!selectedStudent) {
      setLearningRecords([]);
      setQuestionCounts([]);
      setChatMessages([]);
      return;
    }

    // Switching students quickly can let an older request resolve after a
    // newer one and overwrite it with the wrong student's data.
    let cancelled = false;

    const fetchLearningRecords = async () => {
      setLoading(true);
      setRecordsError(false);
      // Clear the previous student's data so it isn't shown under the newly
      // selected name while this request is in flight.
      setLearningRecords([]);
      setQuestionCounts([]);
      setChatMessages([]);
      setChatError(false);
      try {
        // 動態導入 supabase 函數
        const { supabase } = await import('../../lib/supabase');
        const supabaseClient = supabase();

        // Records, question counts and the AI tutor transcript load in
        // parallel. The transcript fails on its own: a chat error shouldn't
        // hide the student's learning records.
        const [
          { data: recordsData, error: recordsError },
          { data: questionData, error: questionError },
          { data: chatData, error: chatLoadError },
        ] = await Promise.all([
          supabaseClient.from('learning_records_view').select('*').eq('student_id', selectedStudent),
          supabaseClient.from('question_counts').select('*').eq('student_id', selectedStudent),
          supabaseClient
            .from('chat_messages')
            .select('id, learning_record_id, lesson_id, message_content, is_user, timestamp, game_id')
            .eq('student_id', selectedStudent)
            .order('timestamp', { ascending: true })
            .limit(1000),
        ]);

        if (recordsError) throw recordsError;
        if (questionError) throw questionError;
        if (cancelled) return;
        if (chatLoadError) console.error('Error fetching chat messages:', chatLoadError);

        // Process records
        const processedRecords = (recordsData || []).map(record => ({
          ...record,
          started_at: record.started_at_taipei || record.started_at || record.start_time,
          completed_at: record.completed_at_taipei || record.completed_at || record.end_time,
          time_spent_seconds: record.time_spent_seconds || record.duration || 0
        }));

        setLearningRecords(processedRecords);
        setQuestionCounts(questionData || []);
        setChatMessages(chatLoadError ? [] : (chatData || []));
        setChatError(Boolean(chatLoadError));
      } catch (error) {
        console.error('Error in fetchLearningRecords:', error);
        if (!cancelled) setRecordsError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchLearningRecords();
    return () => { cancelled = true; };
  }, [selectedStudent, reloadKey]);

  // Which digital game a record's game_id resolves to, keyed by id.
  const gameTitleById = useMemo(() => {
    const map = new Map<string, string>();
    games.forEach(game => map.set(game.id, game.title));
    return map;
  }, [games]);

  const lessonTitleById = useMemo(() => {
    const map = new Map<string, string>();
    // Titles from game manifests first, so a teammate's lesson in a shared game is named too
    manifestLessons.forEach(list => list.forEach(lesson => { if (lesson.title) map.set(lesson.id, lesson.title); }));
    lessons.forEach(lesson => map.set(String(lesson.id), lesson.title));
    return map;
  }, [lessons, manifestLessons]);

  const titleOf = useCallback(
    (lessonId: string) => lessonTitleById.get(String(lessonId)) ?? String(lessonId),
    [lessonTitleById],
  );

  const matchesGame = useCallback((gameId: string | null) => {
    if (selectedGame === ALL_GAMES) return true;
    if (selectedGame === UNCLASSIFIED_GAME) return !gameId;
    return gameId === selectedGame;
  }, [selectedGame]);

  // Student <-> AI tutor conversations under the same game and period
  // filters as every other metric.
  const chatSessions = useMemo(
    () => groupChatSessions(filterChatMessages(chatMessages, dateRange, matchesGame), titleOf),
    [chatMessages, dateRange, matchesGame, titleOf],
  );
  const chatDigest = useMemo(() => conversationDigest(chatSessions), [chatSessions]);

  // Records for the selected game filter. ALL_GAMES keeps everything,
  // UNCLASSIFIED_GAME shows records whose lesson_id didn't resolve to any
  // known game, otherwise show only that game's records.
  const dateScopedRecords = useMemo(
    () => filterByDateRange(learningRecords, dateRange),
    [learningRecords, dateRange],
  );

  const filteredRecords = useMemo(() => {
    if (selectedGame === ALL_GAMES) return dateScopedRecords;
    if (selectedGame === UNCLASSIFIED_GAME) return dateScopedRecords.filter(r => !r.game_id);
    return dateScopedRecords.filter(r => r.game_id === selectedGame);
  }, [dateScopedRecords, selectedGame]);

  const filteredQuestionCounts = useMemo(() => {
    // Question counts carry no date of their own; scope them through the
    // learning record they belong to so the AI-interaction stats match the
    // same period as every other metric.
    const inRange = dateRange === 'all'
      ? questionCounts
      : (() => {
          const recordIds = new Set(dateScopedRecords.map(r => String(r.id)));
          return questionCounts.filter(q => q.learning_record_id && recordIds.has(String(q.learning_record_id)));
        })();
    if (selectedGame === ALL_GAMES) return inRange;
    if (selectedGame === UNCLASSIFIED_GAME) return inRange.filter(q => !q.game_id);
    return inRange.filter(q => q.game_id === selectedGame);
  }, [questionCounts, selectedGame, dateRange, dateScopedRecords]);

  // Calculate statistics from learning records
  const computeStats = (records: LearningRecord[], questionData: QuestionCount[]): LearningStats | null => {
    if (!records || records.length === 0) {
      return null;
    }

    // Helper functions for consistent field access
    const getCompletionField = (record: LearningRecord) =>
      record.completed_at_taipei || record.completed_at || record.end_time;

    const calculateTimeSpent = (record: LearningRecord): number => {
      // If time_spent_seconds is available, use it
      if (record.time_spent_seconds) return record.time_spent_seconds;

      // If duration is available, use it
      if (record.duration) return record.duration;

      // Try to calculate from start and end times
      const startTime = record.started_at_taipei || record.started_at || record.start_time;
      const endTime = record.completed_at_taipei || record.completed_at || record.end_time;

      if (startTime && endTime) {
        const start = new Date(startTime).getTime();
        const end = new Date(endTime).getTime();
        return (end - start) / 1000; // Convert milliseconds to seconds
      }

      return 0; // Default if no data available
    };

    const totalRecords = records.length;
    const totalTimeSpent = records.reduce((sum, record) => sum + calculateTimeSpent(record), 0);
    const completedLessons = records.filter(record => getCompletionField(record)).length;
    const completionRate = (completedLessons / totalRecords) * 100;

    // Find most recent activity
    let lastActive = null;
    if (records.length > 0) {
      // Sort records by date to find the most recent
      const sortedRecords = [...records].sort((a, b) => {
        const dateA = a.started_at_taipei || a.started_at || a.start_time;
        const dateB = b.started_at_taipei || b.started_at || b.start_time;

        if (!dateA) return 1;  // Push records without dates to the end
        if (!dateB) return -1; // Keep records with dates at the beginning

        return new Date(dateB).getTime() - new Date(dateA).getTime(); // Descending order
      });

      const mostRecentRecord = sortedRecords[0];
      const dateField = mostRecentRecord.started_at_taipei ||
                        mostRecentRecord.started_at ||
                        mostRecentRecord.start_time;

      if (dateField) {
        // 使用as進行類型斷言
        lastActive = new Date(dateField).toISOString() as any;
      }
    }

    // Calculate question count metrics
    const totalQuestionCount = questionData.reduce((sum, record) => sum + record.question_count, 0);
    const averageQuestionsPerLesson = totalQuestionCount / records.length;

    return {
      totalRecords,
      totalTimeSpent,
      averageTimePerLesson: totalTimeSpent / totalRecords,
      completedLessons,
      completionRate,
      lastActive,
      totalQuestionCount,
      averageQuestionsPerLesson
    };
  };

  const learningStats = useMemo(
    () => computeStats(filteredRecords, filteredQuestionCounts),
    [filteredRecords, filteredQuestionCounts]
  );

  // Each game's lessons as students play them (a lesson deleted after it was added to a game
  // stays in the game's list, but the game skips it, so the report does too)
  const playableGames = useMemo(
    () => withPlayableLessons(games, new Map(Array.from(manifestLessons.entries()).map(([id, list]) => [id, list.map(lesson => lesson.id)]))),
    [games, manifestLessons],
  );

  // How far the student got in each game: lessons done out of the game's lessons. Records exist
  // only for completed lessons, so a rate over records would always read 100%. Progress is a
  // state, not an activity, so it ignores the date range (but follows the game filter).
  const gameCompletion = useMemo(() => {
    const all = studentCompletion(learningRecords.map(record => ({ ...record, lesson_id: String(record.lesson_id) })), playableGames, titleOf);
    return selectedGame === ALL_GAMES ? all : all.filter(game => game.gameId === selectedGame);
  }, [learningRecords, playableGames, titleOf, selectedGame]);
  const completionTotals = useMemo(() => {
    const total = gameCompletion.reduce((sum, game) => sum + game.total, 0);
    const completed = gameCompletion.reduce((sum, game) => sum + game.completed, 0);
    return { total, completed, rate: total ? (completed / total) * 100 : null };
  }, [gameCompletion]);

  // The class view needs one specific game and its lesson order
  const routeGame = selectedGame !== ALL_GAMES && selectedGame !== UNCLASSIFIED_GAME
    ? playableGames.find(game => game.id === selectedGame && (game.lesson_ids?.length ?? 0) > 0)
    : undefined;
  const routeLessonIds = useMemo(() => (routeGame?.lesson_ids ?? []).map(String), [routeGame]);
  // The intro, as the game decides it: the game's own setting, else the lesson's
  const routeIntroIds = useMemo(() => introLessonIds(routeLessonIds, id =>
    routeGame?.settings?.lessonOverrides?.[id]?.role
      ?? lessons.find(lesson => String(lesson.id) === id)?.metadata?.game_role,
  ), [routeLessonIds, routeGame, lessons]);

  // Per-game comparison for the selected student, independent of the game
  // filter above - this is what answers "how does this student's behavior
  // differ across the games they've played".
  const gameBreakdown = useMemo(() => {
    const getDuration = (record: LearningRecord) =>
      record.time_spent_seconds || record.duration || 0;
    const getCompletionField = (record: LearningRecord) =>
      record.completed_at_taipei || record.completed_at || record.end_time;

    const groups = new Map<string, { gameId: string | null; count: number; totalTime: number; completed: number }>();
    dateScopedRecords.forEach(record => {
      const gameId = record.game_id ?? null;
      const key = gameId ?? UNCLASSIFIED_GAME;
      if (!groups.has(key)) {
        groups.set(key, { gameId, count: 0, totalTime: 0, completed: 0 });
      }
      const group = groups.get(key)!;
      group.count += 1;
      group.totalTime += getDuration(record);
      if (getCompletionField(record)) group.completed += 1;
    });

    const progressByGame = new Map(
      studentCompletion(learningRecords.map(record => ({ ...record, lesson_id: String(record.lesson_id) })), playableGames, titleOf)
        .map(game => [game.gameId, game]),
    );
    return Array.from(groups.entries()).map(([key, group]) => {
      const progress = group.gameId ? progressByGame.get(group.gameId) : undefined;
      return {
        key,
        title: group.gameId ? (gameTitleById.get(group.gameId) ?? t('unknown_game')) : t('unclassified_game'),
        count: group.count,
        totalTime: group.totalTime,
        // Lessons done out of the game's lessons; unknown for records with no game
        completionRate: progress ? (progress.completed / progress.total) * 100 : null,
      };
    }).sort((a, b) => b.count - a.count);
  }, [dateScopedRecords, learningRecords, playableGames, gameTitleById, titleOf, t]);

  // Recent Learning Activities table, newest first - the underlying view
  // has no guaranteed order, so this sorts explicitly rather than assuming
  // fetch order already puts the most recent record first.
  const activityRecords = useMemo(() => {
    const getSortDate = (record: LearningRecord) =>
      record.started_at_taipei || record.started_at || record.start_time;

    return [...filteredRecords].sort((a, b) => {
      const dateA = getSortDate(a);
      const dateB = getSortDate(b);
      if (!dateA) return 1;
      if (!dateB) return -1;
      return new Date(dateB).getTime() - new Date(dateA).getTime();
    });
  }, [filteredRecords]);

  // Give the analysis model teacher-facing lesson names alongside database
  // identifiers. Built from the newest-first list because the analysis only
  // sends the first few records - unsorted, those were arbitrary, not recent.
  const analysisRecords = useMemo(
    () => activityRecords.map(({ discussion_response: _discussion, ...record }) => ({
      ...record,
      lesson_title: lessonTitleById.get(String(record.lesson_id)) ?? String(record.lesson_id),
    })),
    [activityRecords, lessonTitleById],
  );

  // Format time (seconds) to human readable format
  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  // Format date to human readable format
  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return 'N/A';

    try {
      const date = new Date(dateString);

      // Format: yyyy-mm-dd h:mmAM/h:mmPM (with proper capitalization)
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');

      let hours = date.getHours();
      const ampm = hours >= 12 ? 'PM' : 'AM'; // Use uppercase AM/PM
      hours = hours % 12;
      hours = hours ? hours : 12; // convert 0 to 12
      const minutes = String(date.getMinutes()).padStart(2, '0');

      return `${year}-${month}-${day} ${hours}:${minutes}${ampm}`;
    } catch (error) {
      console.error('Error formatting date:', error);
      return 'Invalid date';
    }
  };

  // Get the student name for display and export
  const selectedStudentEntry = students.find(s => s.id === selectedStudent);
  const selectedStudentName = selectedStudentEntry?.name || '';

  const reportScopeLabel = [
    selectedGame === ALL_GAMES
      ? t('all_games')
      : selectedGame === UNCLASSIFIED_GAME
        ? t('unclassified_game')
        : gameTitleById.get(selectedGame) ?? t('unknown_game'),
    dateRangeLabel(dateRange, language === 'zh-TW'),
  ].join(' · ');

  // Add a function to get lesson title by ID
  const getLessonTitle = (lessonId: number | string) => {
    // Convert both IDs to strings for comparison
    const stringLessonId = String(lessonId);
    const lesson = lessons.find(l => String(l.id) === stringLessonId);
    return lesson ? lesson.title : lessonId;
  };

  // Full-page loader only before the selectors have anything to show; after
  // that, student switches load inline so the scope bar stays usable.
  if (loading && !students.length) {
    return <PageLoader />;
  }

  // Prepare safe rendering of data with fallbacks
  const getStartTime = (record: LearningRecord) =>
    record.started_at_taipei || record.started_at || record.start_time;
  const getEndTime = (record: LearningRecord) =>
    record.completed_at_taipei || record.completed_at || record.end_time;
  const getDuration = (record: LearningRecord) =>
    record.time_spent_seconds || record.duration || 0;

  const gameBreakdownColumns: ColumnDef<DataTableFeatures, (typeof gameBreakdown)[number]>[] = [
    { accessorKey: 'title', header: t('game') },
    { accessorKey: 'count', header: t('total_sessions') },
    {
      accessorKey: 'totalTime',
      header: t('total_learning_time'),
      cell: ({ row }) => formatTime(row.original.totalTime),
    },
    {
      accessorKey: 'completionRate',
      header: t('completion_rate'),
      cell: ({ row }) => (row.original.completionRate === null ? '—' : `${row.original.completionRate.toFixed(1)}%`),
    },
  ];

  const activityColumns: ColumnDef<DataTableFeatures, LearningRecord>[] = [
    {
      id: 'lessonTitle',
      accessorFn: (record) => String(getLessonTitle(record.lesson_id)),
      header: t('lesson_title'),
    },
    {
      id: 'game',
      accessorFn: (record) =>
        record.game_id ? (gameTitleById.get(record.game_id) ?? t('unknown_game')) : t('unclassified_game'),
      header: t('game'),
    },
    {
      id: 'started',
      accessorFn: (record) => {
        const value = getStartTime(record);
        return value ? new Date(value).getTime() : 0;
      },
      header: t('started'),
      cell: ({ row }) => formatDate(getStartTime(row.original)),
    },
    {
      id: 'completed',
      accessorFn: (record) => {
        const value = getEndTime(record);
        return value ? new Date(value).getTime() : 0;
      },
      header: t('completed'),
      cell: ({ row }) => {
        const value = getEndTime(row.original);
        return value ? formatDate(value) : '-';
      },
    },
    {
      id: 'timeSpent',
      accessorFn: (record) => getDuration(record),
      header: t('time_spent'),
      cell: ({ row }) => formatTime(getDuration(row.original)),
    },
    {
      id: 'status',
      accessorFn: (record) => (getEndTime(record) ? 'completed' : 'in_progress'),
      header: t('status'),
      cell: ({ row }) =>
        getEndTime(row.original) ? (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            {row.original.discussion_response
              ? (language === 'zh-TW' ? '已提交討論' : 'Discussion submitted')
              : t('completed')}
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
            {t('in_progress')}
          </Badge>
        ),
    },
  ];
  if (activityRecords.some(record => record.discussion_response)) {
    activityColumns.push({
      id: 'discussionResponse',
      header: language === 'zh-TW' ? '討論回覆' : 'Discussion response',
      enableSorting: false,
      cell: ({ row }) => {
        const response = row.original.discussion_response;
        return response ? (
          <details className="min-w-32 max-w-sm whitespace-normal">
            <summary className="cursor-pointer text-primary">{language === 'zh-TW' ? '查看回覆' : 'Read response'}</summary>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{response}</p>
          </details>
        ) : '—';
      },
    });
  }

  return (
    <div className="w-full space-y-7 pb-8">
      <PageHeader
        heading={t('learning_reports')}
        text={t('analyze_learning_patterns')}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => window.print()}
              disabled={loading || filteredRecords.length === 0}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              {language === 'zh-TW' ? '列印 / 存成 PDF' : 'Print / Save as PDF'}
            </Button>
            <ExportButton
              records={filteredRecords}
              studentName={selectedStudentName}
              disabled={loading}
            />
          </div>
        }
      />

      {/* The scope selectors are hidden when printing, so state the scope in
          words for whoever reads the printed/PDF copy. */}
      <p className="hidden text-sm print:block">
        {language === 'zh-TW' ? '學生' : 'Student'}：{selectedStudentName || '-'} · {reportScopeLabel} ·{' '}
        {language === 'zh-TW' ? '列印時間' : 'Printed'}：{printedAt}
      </p>

      <div className="app-panel sticky top-20 z-10 flex flex-col gap-3 p-4 sm:flex-row sm:items-center print:hidden">
        <div className="mr-auto">
          <p className="app-kicker">{language === 'zh-TW' ? '報表範圍' : 'Report scope'}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {language === 'zh-TW' ? '先選擇班級，再查看學生與遊戲；所有數據會同步更新' : 'Choose a class, student and game to update every metric'}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <ClassroomSelector
            classrooms={classrooms}
            selectedClassroom={selectedClassroom}
            onSelectClassroom={setSelectedClassroom}
            chinese={language === 'zh-TW'}
          />
          <StudentSelector
            students={scopedStudents}
            selectedStudent={selectedStudent}
            onSelectStudent={setSelectedStudent}
          />
          <GameSelector
            games={games}
            selectedGame={selectedGame}
            onSelectGame={setSelectedGame}
            allGamesLabel={t('all_games')}
            unclassifiedLabel={t('unclassified_game')}
          />
          <DateRangeSelector value={dateRange} onChange={setDateRange} chinese={language === 'zh-TW'} />
        </div>
      </div>

      {routeGame ? (
        <ClassRouteCard
          gameId={routeGame.id}
          gameTitle={routeGame.title}
          lessonIds={routeLessonIds}
          introIds={routeIntroIds}
          students={scopedStudents}
          titleOf={titleOf}
          chinese={language === 'zh-TW'}
        />
      ) : selectedGame === ALL_GAMES && (
        <p className="text-sm text-muted-foreground print:hidden">
          {language === 'zh-TW'
            ? '選擇一個遊戲，就能看到全班目前停在哪一關。'
            : 'Choose a game to see where the whole class is on its route.'}
        </p>
      )}

      {!loading && !recordsError && dateScopedRecords.length > 0 && gameBreakdown.length > 1 && (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>{t('games_comparison')}</CardTitle>
            <CardDescription>{t('games_comparison_desc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable columns={gameBreakdownColumns} data={gameBreakdown} />
          </CardContent>
        </Card>
      )}

      {loading ? (
        <Card className="shadow-none">
          <CardContent className="flex h-64 flex-col items-center justify-center gap-3 p-6" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              {language === 'zh-TW' ? '正在載入學習紀錄…' : 'Loading learning records…'}
            </p>
          </CardContent>
        </Card>
      ) : recordsError ? (
        <Card className="shadow-none border-destructive/30">
          <CardContent className="flex h-64 flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
            <AlertTriangle className="h-10 w-10 text-destructive" aria-hidden="true" />
            <h3 className="text-lg font-medium">
              {language === 'zh-TW' ? '學習紀錄載入失敗' : 'Could not load learning records'}
            </h3>
            <p className="max-w-md text-sm text-muted-foreground">
              {language === 'zh-TW'
                ? '這不代表學生沒有資料，可能是網路或伺服器暫時異常。請稍後重試。'
                : "This doesn't mean the student has no records - the network or server may be temporarily unavailable."}
            </p>
            <Button variant="outline" size="sm" onClick={() => setReloadKey(k => k + 1)}>
              {language === 'zh-TW' ? '重新載入' : 'Retry'}
            </Button>
          </CardContent>
        </Card>
      ) : filteredRecords.length === 0 ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center justify-center p-6 h-64">
            <BarChart2 className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-xl font-medium mb-2">{t('no_learning_data')}</h3>
            <p className="text-muted-foreground text-center max-w-md mb-8">
              {!selectedStudent
                ? t('select_student_prompt')
                : learningRecords.length === 0
                  ? t('no_records_yet')
                  : dateScopedRecords.length === 0
                    ? (language === 'zh-TW'
                        ? `「${dateRangeLabel(dateRange, true)}」內沒有學習紀錄，可改選更長的期間。`
                        : `No learning records in "${dateRangeLabel(dateRange, false)}". Try a longer period.`)
                    : t('no_records_for_game')}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Stats Overview */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <Card className="shadow-none">
              <CardContent className="p-4 md:p-6">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">{t('total_learning_time')}</p>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="mt-3">
                  <h3 className="text-2xl font-bold">{formatTime(learningStats?.totalTimeSpent || 0)}</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t('avg_per_lesson', { time: formatTime(learningStats?.averageTimePerLesson || 0) })}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardContent className="p-4 md:p-6">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">{t('completion_rate')}</p>
                  <BarChart2 className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="mt-3">
                  <h3 className="text-2xl font-bold">
                    {completionTotals.rate === null ? '—' : `${completionTotals.rate.toFixed(1)}%`}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {completionTotals.total
                      ? (language === 'zh-TW'
                          ? `${completionTotals.total} 關中完成 ${completionTotals.completed} 關`
                          : `${completionTotals.completed} of ${completionTotals.total} lessons`)
                      : (language === 'zh-TW' ? '選擇的遊戲沒有關卡清單' : 'No lesson list for these games')}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardContent className="p-4 md:p-6">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">{t('last_activity')}</p>
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="mt-3">
                  <h3 className="text-lg font-bold">
                    {learningStats?.lastActive ? formatDate(learningStats.lastActive) : t('not_available')}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {filteredRecords.length} {t('total_sessions')}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardContent className="p-4 md:p-6">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">{t('ai_interaction_count')}</p>
                  <MessageSquare className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="mt-3">
                  <h3 className="text-2xl font-bold">
                    {learningStats?.totalQuestionCount || 0}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t('ai_interactions_per_lesson', { count: learningStats?.averageQuestionsPerLesson?.toFixed(1) || '0' })}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* AI Analysis Report sits right after the headline stats, ahead of
              the detail charts/table below - it's the synthesized takeaway,
              not a footnote at the bottom of a long page. */}
          <AIAnalysisReport
            key={selectedStudent ?? 'none'}
            learningRecords={analysisRecords}
            learningStats={learningStats}
            selectedStudentName={selectedStudentName}
            // Saved reports reference a roster row, which guests don't have:
            // they can still generate an analysis, it just isn't kept.
            studentId={selectedStudentEntry?.guest ? null : selectedStudent}
            scopeLabel={reportScopeLabel}
            conversation={chatDigest}
          />

          {/* Data Visualization Tabs. flex-wrap lets all 5 labels stay
              visible and one tap away at any width, in both languages
              (verified down to a 320px viewport) - no off-screen content
              to hint at, so no separate mobile Select is needed. */}
          <Tabs value={chartView} onValueChange={setChartView} className="w-full">
            <TabsList className="mb-4 h-auto w-full flex-wrap justify-start gap-1 print:hidden">
              <TabsTrigger value="time-spent">{t('time_distribution')}</TabsTrigger>
              <TabsTrigger value="completion">{t('completion_rates')}</TabsTrigger>
              <TabsTrigger value="timeline">{t('learning_timeline')}</TabsTrigger>
              <TabsTrigger value="ai-interactions">{t('ai_interaction_distribution')}</TabsTrigger>
              <TabsTrigger value="conversations">
                {language === 'zh-TW' ? 'AI 對話內容' : 'AI conversations'}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="time-spent" className="mt-0">
              <Card className="shadow-none">
                <CardHeader>
                  <CardTitle>{t('learning_time_distribution')}</CardTitle>
                  <CardDescription>
                    {t('time_spent_analysis')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <TimeSpentChart records={filteredRecords} titleOf={titleOf} />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="completion" className="mt-0">
              <Card className="shadow-none">
                <CardHeader>
                  <CardTitle>{t('lesson_completion_analysis')}</CardTitle>
                  <CardDescription>
                    {t('completion_vs_progress')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <CompletionRateChart games={gameCompletion} />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="timeline" className="mt-0">
              <Card className="shadow-none">
                <CardHeader>
                  <CardTitle>{t('learning_activity_timeline')}</CardTitle>
                  <CardDescription>
                    {t('chronological_view')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <LearningTimeline records={filteredRecords} titleOf={titleOf} />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="ai-interactions" className="mt-0">
              <Card className="shadow-none">
                <CardHeader>
                  <CardTitle>{t('ai_interaction_distribution')}</CardTitle>
                  <CardDescription>
                    {t('ai_interaction_by_lesson')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <AIInteractionChart records={filteredQuestionCounts} titleOf={titleOf} />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="conversations" className="mt-0">
              <Card className="shadow-none">
                <CardHeader>
                  <CardTitle>{language === 'zh-TW' ? '學生與 AI 助教的對話' : 'Student conversations with the AI tutor'}</CardTitle>
                  <CardDescription>
                    {language === 'zh-TW'
                      ? '看學生實際問了什麼、在哪些觀念卡關，以及 AI 助教如何回應'
                      : 'What the student actually asked, where they got stuck, and how the AI tutor replied'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ChatInsights
                    key={selectedStudent ?? 'none'}
                    sessions={chatSessions}
                    chinese={language === 'zh-TW'}
                    loadFailed={chatError}
                    onRetry={() => setReloadKey(k => k + 1)}
                  />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Recent Records */}
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle>{t('recent_learning')}</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={activityColumns}
                data={activityRecords}
                searchColumn="lessonTitle"
                searchPlaceholder={t('search_by_lesson')}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
