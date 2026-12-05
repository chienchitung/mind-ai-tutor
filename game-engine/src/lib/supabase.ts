import { createClient } from '@supabase/supabase-js'
import { v4 as uuidv4 } from 'uuid'
import { gameStorageKey } from './game-storage'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export interface LearningRecord {
  id?: number
  student_id: string
  student_name: string
  student_ref_id?: string | null
  lesson_id: string | number
  started_at: string
  completed_at: string
  time_spent_seconds: number
  answer_attempts: number
  game_id?: string | null
  game_assignment_id?: string | null
  discussion_response?: string
}

export interface LeaderboardEntry {
  id?: number
  student_id: string
  student_name: string
  student_ref_id?: string | null
  completion_time_seconds: number
  completion_time_string: string
  completed_at: string
  started_at: string
  stars_earned: number
  rank?: number
  game_id?: string | null
  game_assignment_id?: string | null
}

export interface VerifiedStudent {
  student_id: string
  student_name: string
  student_display_name?: string | null
  grade: number | null
  classroom_name?: string | null
  game_assignment_id?: string | null
  assignment_count?: number
}

// Verifies a teacher-issued login code against public.students via a
// SECURITY DEFINER RPC, so the anon key can never read the roster table
// directly (RLS on students only allows the owning teacher). Returns null
// for an invalid/unknown code.
export async function verifyStudentLoginCode(
  code: string,
  gameId?: string,
  assignmentId?: string | null,
): Promise<VerifiedStudent | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;

  let result = gameId
    ? await supabase.rpc('verify_student_game_login_code', {
        p_code: trimmed,
        p_game_id: gameId,
        p_assignment_id: assignmentId ?? null,
      })
    : await supabase.rpc('verify_student_login_code', { p_code: trimmed });

  // Keep deployments backwards compatible while the new migration and the
  // game-engine release roll out. The fallback preserves existing behavior;
  // automatic class resolution starts as soon as the RPC is available.
  if (result.error && gameId) {
    result = assignmentId
      ? await supabase.rpc('verify_student_assignment_login_code', {
          p_code: trimmed,
          p_assignment_id: assignmentId,
          p_game_id: gameId,
        })
      : await supabase.rpc('verify_student_login_code', { p_code: trimmed });
  }

  const { data, error } = result;

  if (error) {
    console.error('Error verifying student login code:', error.message || JSON.stringify(error));
    return null;
  }

  const row = Array.isArray(data) ? data[0] : data;
  // Defensive guard for malformed/legacy RPC responses. A successful login
  // must always contain both the roster UUID and a non-empty display name.
  if (
    !row ||
    typeof row.student_id !== 'string' ||
    !row.student_id ||
    typeof row.student_name !== 'string' ||
    !row.student_name.trim()
  ) return null;

  return {
    student_id: row.student_id,
    student_name: row.student_name,
    ...(typeof row.student_display_name === 'string' ? { student_display_name: row.student_display_name } : {}),
    grade: row.grade ?? null,
    ...(typeof row.classroom_name === 'string' ? { classroom_name: row.classroom_name } : {}),
    ...(typeof row.game_assignment_id === 'string' ? { game_assignment_id: row.game_assignment_id } : {}),
    ...(typeof row.assignment_count === 'number' ? { assignment_count: row.assignment_count } : {}),
  };
}

// Reads the real student row id set by a successful login-code verification.
// Absent for anonymous play (the default) - every insert below treats it as
// optional, so this never affects the anonymous flow.
function getStoredStudentRefId(gameId?: string | null): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(gameStorageKey(gameId ?? undefined, 'student_ref_id'));
}

export function getStoredGameAssignmentId(gameId?: string | null): string | null {
  if (typeof window === 'undefined' || !gameId) return null;
  return localStorage.getItem(gameStorageKey(gameId, 'game_assignment_id'));
}

// Cloud learning data is only written after a teacher-issued code has linked
// this browser to a roster row. Guest play remains entirely device-local.
export function hasLinkedStudent(gameId?: string | null): boolean {
  return Boolean(getStoredStudentRefId(gameId));
}

/**
 * Lessons a signed-in student has completed in this game (and class assignment), from their
 * learning records. Null when there is nothing to ask (a guest, the legacy game) or the lookup
 * failed - the caller then keeps the progress saved on this browser as it is.
 */
export async function getCompletedLessonIds(gameId?: string | null): Promise<string[] | null> {
  const studentRefId = getStoredStudentRefId(gameId)
  if (!gameId || !studentRefId) return null
  const { data, error } = await supabase.rpc('get_student_completed_lessons', {
    p_student_ref_id: studentRefId,
    p_game_id: gameId,
    p_game_assignment_id: getStoredGameAssignmentId(gameId),
  })
  if (error) {
    console.error('Error loading completed lessons:', error.message || JSON.stringify(error))
    return null
  }
  if (!Array.isArray(data)) return null
  // A set-returning function of text comes back as plain strings (or rows, on older clients)
  return data
    .map(row => (typeof row === 'string' ? row : (row as { get_student_completed_lessons?: unknown })?.get_student_completed_lessons))
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
}

export interface LeaderboardStats {
  total_participants: number;
  fastest_time: string;
  average_time: string;
  rankings: { student_id: string, student_name: string, completion_time_string: string, rank: number }[];
}

export interface LessonOrderMapping {
  id: string;
  created_at: string;
  user_id: string;
  game_id: string;
  mapping: {
    number: number;
    lesson_id: string;
    genially_link?: string;
  }[];
}

export interface ChatMessageRecord {
  id?: string;
  /** Null for a message saved as sent, before the lesson is completed (see attachLessonChatMessages) */
  learning_record_id: string | null
  student_id: string
  student_ref_id?: string | null
  lesson_id: string
  message_content: string
  is_user: boolean
  timestamp: string
  game_id?: string | null
  game_assignment_id?: string | null
}

export interface QuestionCountRecord {
  id?: string
  learning_record_id: string
  student_id: string
  student_ref_id?: string | null
  lesson_id: string
  question_count: number
  game_id?: string | null
  game_assignment_id?: string | null
}

export async function saveLearningRecord(record: Omit<LearningRecord, 'id'>) {
  try {
    if (!hasLinkedStudent(record.game_id)) return [];
    // Validate input data
    if (!record.student_id || !record.student_name || !record.lesson_id || 
        !record.started_at || !record.completed_at) {
      throw new Error('Missing required fields for learning record');
    }

    // Generate a unique UUID for the ID field
    const recordWithId = {
      ...record,
      student_ref_id: record.student_ref_id ?? getStoredStudentRefId(record.game_id),
      game_assignment_id: record.game_assignment_id === undefined ? getStoredGameAssignmentId(record.game_id) : record.game_assignment_id,
      id: uuidv4()
    };

    const { data, error } = await supabase
      .from('learning_records')
      .insert([recordWithId]);

    if (error?.code === '23505' && record.discussion_response && error.message.includes('learning_records_discussion_once')) {
      // The first submission is the record of completion, even after a retry or another tab.
      return [];
    }
    if (error) {
      console.error('Error saving learning record:', error.message || JSON.stringify(error));
      throw error;
    }

    return [recordWithId];
  } catch (error) {
    console.error('Error in saveLearningRecord:', error instanceof Error ? error.message : JSON.stringify(error));
    throw error;
  }
}

export async function saveLeaderboardEntry(entry: Omit<LeaderboardEntry, 'id' | 'rank' | 'started_at'>) {
  try {
    if (!hasLinkedStudent(entry.game_id)) return [];
    // 驗證必要的數據
    if (!entry.student_id || !entry.student_name || !entry.completion_time_seconds || 
        !entry.completion_time_string || !entry.completed_at) {
      const errorMsg = 'Missing required fields for leaderboard entry';
      console.error(errorMsg);
      throw new Error(errorMsg);
    }
    
    // 從 localStorage 獲取開始時間
    const startTime = localStorage.getItem(gameStorageKey(entry.game_id ?? undefined, 'start_time'));
    if (!startTime) {
      console.error('Missing start time in localStorage');
      throw new Error('Missing start time');
    }

    // 總是插入新記錄，並加上UUID
    const { data, error } = await supabase
      .from('leaderboard')
      .insert([{
        ...entry,
        student_ref_id: entry.student_ref_id ?? getStoredStudentRefId(entry.game_id),
        game_assignment_id: entry.game_assignment_id ?? getStoredGameAssignmentId(entry.game_id),
        started_at: startTime,
        id: uuidv4()
      }]);

    if (error) {
      console.error('Error saving leaderboard entry:', error.message || JSON.stringify(error));
      throw error;
    }
    
    return data || [];
  } catch (error) {
    console.error('Error in saveLeaderboardEntry:', error instanceof Error ? error.message : JSON.stringify(error));
    throw error;
  }
}

export interface GuestPlayStat {
  game_id: string
  lesson_id: string | number
  started_at: string
  completed_at: string
  time_spent_seconds: number
  answer_attempts: number
  is_final_lesson?: boolean
}

// Anonymous aggregate stats for guest (no login-code) play, visible only to
// the game's own creator - see supabase/scripts/add_guest_play_stats.sql for why this
// is its own table (no name, no student id at all) rather than relaxing
// learning_records'/leaderboard's roster-linked guarantee for guests.
export async function saveGuestPlayStats(stat: GuestPlayStat) {
  try {
    if (!stat.game_id || hasLinkedStudent(stat.game_id)) return null;

    const { error } = await supabase.from('guest_play_stats').insert([{
      game_id: stat.game_id,
      lesson_id: String(stat.lesson_id),
      started_at: stat.started_at,
      completed_at: stat.completed_at,
      time_spent_seconds: stat.time_spent_seconds,
      answer_attempts: stat.answer_attempts,
      is_final_lesson: stat.is_final_lesson ?? false,
    }]);

    if (error) {
      console.error('Error saving guest play stats:', error.message || JSON.stringify(error));
      return null;
    }
    return true;
  } catch (error) {
    console.error('Error in saveGuestPlayStats:', error instanceof Error ? error.message : JSON.stringify(error));
    return null;
  }
}

export interface GuestChatMessage {
  game_id: string
  lesson_id: string
  message_content: string
  is_user: boolean
}

// De-identified Ellis AI tutor transcript for guest (no login-code) play -
// the same relationship to chat_messages that saveGuestPlayStats has to
// learning_records (see supabase/scripts/add_guest_chat_messages.sql). No student
// name or id is ever included, only which game/lesson the exchange
// happened in.
export async function saveGuestChatMessage(message: GuestChatMessage) {
  try {
    if (!message.game_id || hasLinkedStudent(message.game_id)) return null;

    const { error } = await supabase.from('guest_chat_messages').insert([{
      game_id: message.game_id,
      lesson_id: message.lesson_id,
      message_content: message.message_content,
      is_user: message.is_user,
    }]);

    if (error) {
      console.error('Error saving guest chat message:', error.message || JSON.stringify(error));
      return null;
    }
    return true;
  } catch (error) {
    console.error('Error in saveGuestChatMessage:', error instanceof Error ? error.message : JSON.stringify(error));
    return null;
  }
}

export async function getLeaderboard(gameId?: string, assignmentId?: string | null): Promise<LeaderboardEntry[]> {
  const { data, error } = gameId
    ? await supabase.rpc('get_public_assignment_leaderboard', {
        p_game_id: gameId,
        p_game_assignment_id: assignmentId ?? getStoredGameAssignmentId(gameId),
      })
    : await supabase.rpc('get_public_game_leaderboard', { p_game_id: null });

  if (error) {
    console.error('Error fetching leaderboard:', error)
    throw error
  }

  return data || []
}

interface ScoreRecord {
  student_id: string;
  completion_time_seconds: number;
}

export async function getPlayerRank(student_id: string, gameId?: string, assignmentId?: string | null): Promise<number> {
  if (!hasLinkedStudent(gameId)) return 0;
  const { data, error } = gameId
    ? await supabase.rpc('get_assignment_player_rank', {
        p_student_ref_id: student_id,
        p_game_id: gameId,
        p_game_assignment_id: assignmentId ?? getStoredGameAssignmentId(gameId),
      })
    : await supabase.rpc('get_game_player_rank', { p_student_ref_id: student_id, p_game_id: null });
  if (error) throw error;
  return typeof data === 'number' ? data : 0;
}

interface LeaderboardRecord {
  student_id: string;
  student_name: string;
  completion_time_seconds: number;
  completion_time_string: string;
}

export async function getLeaderboardStats(gameId?: string, assignmentId?: string | null): Promise<LeaderboardStats> {
  const { data, error } = gameId
    ? await supabase.rpc('get_public_assignment_leaderboard', {
        p_game_id: gameId,
        p_game_assignment_id: assignmentId ?? getStoredGameAssignmentId(gameId),
      })
    : await supabase.rpc('get_public_game_leaderboard', { p_game_id: null });

  if (error) {
    console.error('Error fetching leaderboard stats:', error);
    throw error;
  }

  if (!data || data.length === 0) {
    return {
      total_participants: 0,
      fastest_time: '--:--',
      average_time: '--:--',
      rankings: []
    };
  }

  // 計算不重複用戶數
  const uniqueUsers = new Set((data as LeaderboardRecord[]).map((record: LeaderboardRecord) => record.student_id));
  const totalParticipants = uniqueUsers.size;

  // 獲取每個用戶的最佳成績
  const bestScores = Array.from(uniqueUsers).map(userId => {
    return (data as LeaderboardRecord[])
      .filter((record: LeaderboardRecord) => record.student_id === userId)
      .reduce((best: LeaderboardRecord, current: LeaderboardRecord) => 
        best.completion_time_seconds < current.completion_time_seconds ? best : current
      );
  }).sort((a: LeaderboardRecord, b: LeaderboardRecord) => a.completion_time_seconds - b.completion_time_seconds);

  const fastestTime = bestScores[0].completion_time_string;
  const averageSeconds = Math.floor(
    bestScores.reduce((sum, record) => sum + record.completion_time_seconds, 0) / totalParticipants
  );
  const averageMinutes = Math.floor(averageSeconds / 60);
  const averageRemainingSeconds = averageSeconds % 60;
  const averageTime = `${averageMinutes}分${averageRemainingSeconds}秒`;

  // The RPC already returns one best score per learner with identifiers
  // masked inside Postgres, before anything reaches an anonymous client.
  const rankings = bestScores.map((record, index) => {
    return {
      student_id: record.student_id,
      student_name: record.student_name,
      completion_time_string: record.completion_time_string,
      rank: index + 1
    };
  });

  return {
    total_participants: totalParticipants,
    fastest_time: fastestTime,
    average_time: averageTime,
    rankings
  };
}

export async function getLessonOrderMappings(): Promise<LessonOrderMapping[]> {
  try {
    const { data, error } = await supabase
      .from('lesson_order_mappings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Error fetching lesson order mappings:', error);
      throw error;
    }

    // Ensure each mapping has the correct structure
    if (data && data.length > 0) {
      // Make sure mapping is parsed as an array
      const parsedData = data.map(item => {
        let mapping = item.mapping;
        
        // If mapping is a string, parse it
        if (typeof mapping === 'string') {
          try {
            mapping = JSON.parse(mapping);
          } catch (e) {
            console.error('Error parsing mapping JSON:', e);
            mapping = [];
          }
        }
        
        // Ensure number is a number type
        const validMapping = Array.isArray(mapping) 
          ? mapping.map(m => ({
              number: typeof m.number === 'string' ? parseInt(m.number, 10) : m.number,
              lesson_id: m.lesson_id,
              genially_link: m.genially_link
            }))
          : [];
        
        return {
          ...item,
          mapping: validMapping
        };
      });
      
      return parsedData;
    }

    return data || [];
  } catch (error) {
    console.error('Error in getLessonOrderMappings:', error);
    return [];
  }
}

// Function to save chat messages to Supabase
export async function saveChatMessage(message: Omit<ChatMessageRecord, 'id'>) {
  try {
    if (!hasLinkedStudent(message.game_id)) return null;
    // Validate input data
    if (!message.student_id || !message.lesson_id || !message.message_content) {
      throw new Error('Missing required fields for chat message');
    }

    // Generate a unique UUID for the ID field
    const messageWithId = {
      ...message,
      student_ref_id: message.student_ref_id ?? getStoredStudentRefId(message.game_id),
      game_assignment_id: message.game_assignment_id ?? getStoredGameAssignmentId(message.game_id),
      id: uuidv4()
    };

    const { data, error } = await supabase
      .from('chat_messages')
      .insert([messageWithId]);

    if (error) {
      console.error('Error saving chat message:', error.message || JSON.stringify(error));
      throw error;
    }

    return data || [messageWithId];
  } catch (error) {
    console.error('Error in saveChatMessage:', error instanceof Error ? error.message : JSON.stringify(error));
    // Don't throw to prevent breaking the chat flow
    return null;
  }
}

/**
 * At lesson completion: links the student's messages for the lesson that were saved as sent
 * (no learning record yet) to the new record, and adds their questions to its count.
 * Returns the questions attached, or null when that failed.
 */
export async function attachLessonChatMessages(learningRecordId: string, gameId?: string | null): Promise<number | null> {
  try {
    const studentRefId = getStoredStudentRefId(gameId);
    if (!studentRefId) return null;
    const { data, error } = await supabase.rpc('attach_lesson_chat_messages', {
      p_learning_record_id: learningRecordId,
      p_student_ref_id: studentRefId,
    });
    if (error) throw error;
    return typeof data === 'number' ? data : null;
  } catch (error) {
    console.error('Error in attachLessonChatMessages:', error instanceof Error ? error.message : JSON.stringify(error));
    return null;
  }
}

// Function to get or create a question count record
export async function getOrCreateQuestionCount(record: Omit<QuestionCountRecord, 'id' | 'question_count'>): Promise<{ id: string, question_count: number } | null> {
  if (!hasLinkedStudent(record.game_id)) return null;
  return { id: record.learning_record_id, question_count: 0 };
}

// Function to increment the question count
export async function incrementQuestionCount(id: string, gameId?: string | null): Promise<number | null> {
  try {
    const studentRefId = getStoredStudentRefId(gameId);
    if (!studentRefId) return null;
    const { data, error } = await supabase.rpc('increment_game_question_count', {
      p_learning_record_id: id,
      p_student_ref_id: studentRefId,
      p_increment: 1,
    });
    if (error) throw error;
    return typeof data === 'number' ? data : null;
  } catch (error) {
    console.error('Error in incrementQuestionCount:', error instanceof Error ? error.message : JSON.stringify(error));
    return null;
  }
}

// Function to get learning record ID for a student and lesson
export async function getLearningRecordId(studentId: string, lessonId: string, gameId?: string): Promise<string | null> {
  try {
    if (!hasLinkedStudent(gameId)) return null;
    const { data, error } = gameId
      ? await supabase.rpc('get_latest_assignment_learning_record_id', {
          p_student_ref_id: studentId,
          p_lesson_id: lessonId,
          p_game_id: gameId,
          p_game_assignment_id: getStoredGameAssignmentId(gameId),
        })
      : await supabase.rpc('get_latest_learning_record_id', {
          p_student_ref_id: studentId,
          p_lesson_id: lessonId,
          p_game_id: null,
        });

    if (error) {
      console.error('Error getting learning record ID:', error.message || JSON.stringify(error));
      throw error;
    }

    return typeof data === 'string' ? data : null;
  } catch (error) {
    console.error('Error in getLearningRecordId:', error instanceof Error ? error.message : JSON.stringify(error));
    return null;
  }
}

export interface PublicLesson {
  id: string
  /** Exercises with their question only: answers are checked on the server (checkLessonAnswer) */
  practice_exercises: unknown
  genially_link: string | null
  markdown_content: string | null
  teaching_content?: string | null
  learning_flow?: string | null
  challenge_type?: string | null
}

/**
 * One lesson's student-facing content, for the original Excel route (no game in the URL). Only
 * lessons that are part of an active game; never the answers.
 */
export async function getPublicLesson(lessonId: string): Promise<PublicLesson | null> {
  const { data, error } = await supabase.rpc('get_public_lesson', { p_lesson_id: lessonId })
  // PGRST202: before migration 20261129150000 the function doesn't exist, but the table is readable
  if (error?.code === 'PGRST202') {
    const { data: row } = await supabase
      .from('lessons')
      .select('id, practice_exercises, genially_link, markdown_content, teaching_content, metadata')
      .eq('id', lessonId)
      .maybeSingle()
    if (!row) return null
    const { metadata, ...lesson } = row
    const settings = metadata as Record<string, unknown> | null
    return {
      ...lesson,
      learning_flow: typeof settings?.learning_flow === 'string' ? settings.learning_flow : null,
      challenge_type: typeof settings?.challenge_type === 'string' ? settings.challenge_type : null,
    }
  }
  if (error) {
    console.error('Error fetching lesson:', error.message || JSON.stringify(error))
    return null
  }
  return (data as PublicLesson | null) ?? null
}

export interface AnswerCheck {
  correct: boolean
  discussionSubmitted?: boolean
  /** The worked answer: given when the answer is right, or when asked for (never on the final challenge) */
  explanation: string | null
}

/** The database doesn't have check_lesson_answer yet (before migration 20261129150000 is applied). */
export const ANSWER_CHECK_UNAVAILABLE = 'unavailable' as const

/**
 * Checks a student's answer to a lesson's exercise on the server, where the answer stays.
 * With `reveal`, asks for the explanation without a right answer (the "直接看解答" button).
 * Returns null when the server could not be reached, and ANSWER_CHECK_UNAVAILABLE before the
 * database has the function.
 */
export async function checkLessonAnswer(
  gameId: string | null | undefined,
  lessonId: string,
  answer: string,
  reveal = false,
): Promise<AnswerCheck | typeof ANSWER_CHECK_UNAVAILABLE | null> {
  const { data, error } = await supabase.rpc('check_lesson_answer', {
    p_game_id: gameId ?? null,
    p_lesson_id: lessonId,
    p_answer: answer,
    p_reveal: reveal,
  })
  // PGRST202: no such function
  if (error?.code === 'PGRST202') return ANSWER_CHECK_UNAVAILABLE
  if (error || !data) {
    console.error('Error checking answer:', error?.message || 'no result')
    return null
  }
  const result = data as { correct?: unknown; discussion_submitted?: unknown; explanation?: unknown }
  return {
    correct: result.correct === true,
    ...(typeof result.discussion_submitted === 'boolean' ? { discussionSubmitted: result.discussion_submitted } : {}),
    explanation: typeof result.explanation === 'string' ? result.explanation : null,
  }
}

// Function to get all Genially links for all lessons
export async function getAllGeniallyLinks(): Promise<Map<string, string>> {
  try {
    const mappingsData = await getLessonOrderMappings();
    const geniallyLinks = new Map<string, string>();
    
    if (mappingsData.length > 0 && mappingsData[0].mapping && mappingsData[0].mapping.length > 0) {
      mappingsData[0].mapping.forEach(m => {
        if (m.lesson_id && m.genially_link) {
          geniallyLinks.set(m.lesson_id, m.genially_link);
        }
      });
    }
    
    return geniallyLinks;
  } catch (error) {
    console.error('Error getting all Genially links:', error instanceof Error ? error.message : JSON.stringify(error));
    return new Map<string, string>();
  }
}
