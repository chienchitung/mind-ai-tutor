import { UserProgress } from '@/types/lesson'
import { gameStorageKey } from '@/lib/game-storage'

const PROGRESS_KEY = 'excel_master_progress'

/**
 * Progress is kept per student, so students sharing a computer each have their own.
 * Before anyone signs in (or for the legacy single-player game) it has no owner.
 */
function progressKey(gameId?: string, studentId = currentStudent(gameId)): string {
  return gameStorageKey(gameId, studentId ? `${PROGRESS_KEY}:${studentId}` : PROGRESS_KEY)
}

function currentStudent(gameId?: string): string | null {
  try { return localStorage.getItem(gameStorageKey(gameId, 'student_id')) } catch { return null }
}

function save(gameId: string | undefined, progress: UserProgress) {
  localStorage.setItem(progressKey(gameId), JSON.stringify(progress))
}

export function getProgress(gameId?: string, initialLessonId?: string): UserProgress {
  if (typeof window === 'undefined') {
    return getInitialProgress(initialLessonId)
  }

  const savedProgress = localStorage.getItem(progressKey(gameId))
    // Saved before progress was kept per student: it belongs to whoever is signed in now
    ?? adoptUnownedProgress(gameId)
  if (!savedProgress) {
    return getInitialProgress(initialLessonId)
  }

  try {
    return JSON.parse(savedProgress)
  } catch {
    return getInitialProgress(initialLessonId)
  }
}

/** Moves progress saved without an owner to the student signed in now. */
function adoptUnownedProgress(gameId?: string): string | null {
  const student = currentStudent(gameId)
  if (!student) return null
  const unowned = localStorage.getItem(progressKey(gameId, null))
  if (unowned === null) return null
  localStorage.setItem(progressKey(gameId, student), unowned)
  localStorage.removeItem(progressKey(gameId, null))
  return unowned
}

/**
 * Called just before a different student signs in on this browser: progress still saved
 * without an owner was the previous student's, so it is filed under their name first and
 * the newcomer does not inherit it.
 */
export function fileProgressUnder(gameId: string | undefined, previousStudentId: string | null) {
  if (typeof window === 'undefined' || !previousStudentId) return
  const unowned = localStorage.getItem(progressKey(gameId, null))
  if (unowned === null) return
  if (localStorage.getItem(progressKey(gameId, previousStudentId)) === null) {
    localStorage.setItem(progressKey(gameId, previousStudentId), unowned)
  }
  localStorage.removeItem(progressKey(gameId, null))
}

/**
 * Lessons restored from another computer were timed there, so this browser's game clock does
 * not cover the whole game: such a run must not post a whole-game leaderboard time.
 * Marked per student, alongside their progress.
 */
const TIMING_KEY = 'timing_partial'
function timingKey(gameId?: string) {
  const student = currentStudent(gameId)
  return gameStorageKey(gameId, student ? `${TIMING_KEY}:${student}` : TIMING_KEY)
}
export function wholeGameTimeKnown(gameId?: string): boolean {
  try { return localStorage.getItem(timingKey(gameId)) !== '1' } catch { return true }
}
export function forgetPartialTiming(gameId?: string) {
  try { localStorage.removeItem(timingKey(gameId)) } catch { /* nothing to forget */ }
}

/** Whose progress is being kept right now: the student and class assignment it is saved under. */
export function progressOwner(gameId?: string): string {
  return progressKey(gameId)
}

export interface CompletedLessonsMerge {
  starsPerLesson: number
  xpPerLesson: number
  /**
   * The owner (from progressOwner) the completions were looked up for. When another student or
   * assignment is active by the time they arrive, they are dropped instead of merged.
   */
  owner: string
  /**
   * Lessons with no learning record of their own (the intro) that any later completion implies;
   * added without rewards, as completing them here gives none.
   */
  impliedLessonIds?: string[]
}

/**
 * Adds lessons the student completed elsewhere (another computer, cleared browser data) to the
 * progress on this one, with the same stars and experience a completion here would have given.
 * Returns the progress, saved, or null when it belongs to someone else now.
 */
export function mergeCompletedLessons(
  completedLessonIds: string[],
  { starsPerLesson, xpPerLesson, owner, impliedLessonIds = [] }: CompletedLessonsMerge,
  gameId?: string,
  initialLessonId?: string,
): UserProgress | null {
  if (progressOwner(gameId) !== owner) return null
  const progress = getProgress(gameId, initialLessonId)
  const missing = Array.from(new Set(completedLessonIds)).filter(id => !progress.completedLessons.includes(id))
  const implied = completedLessonIds.length
    ? impliedLessonIds.filter(id => !progress.completedLessons.includes(id) && !missing.includes(id))
    : []
  if (missing.length === 0 && implied.length === 0) return progress
  progress.completedLessons = [...implied, ...progress.completedLessons, ...missing]
  progress.stars += starsPerLesson * missing.length
  progress.exp += xpPerLesson * missing.length
  progress.level = Math.max(progress.level, Math.floor(progress.exp / 100) + 1)
  save(gameId, progress)
  if (missing.length) localStorage.setItem(timingKey(gameId), '1')
  return progress
}

export function getInitialProgress(initialLessonId?: string): UserProgress {
  return {
    completedLessons: [],
    stars: 0,
    streak: 1,
    level: 1,
    exp: 0,
    dailyProgress: 0,
    currentLesson: initialLessonId ?? "a1b2c3d4-e5f6-47a8-9b0c-1d2e3f4a5b6c",
    completed: false
  }
}

export function resetProgress(gameId?: string, initialLessonId?: string) {
  if (typeof window !== 'undefined') {
    forgetPartialTiming(gameId)
    save(gameId, getInitialProgress(initialLessonId))
  }
}

export function updateLessonProgress(
  lessonId: string,
  starsEarned: number,
  expEarned: number,
  gameId?: string,
  initialLessonId?: string,
): UserProgress {
  const currentProgress = getProgress(gameId, initialLessonId)

  // Reward claims adjust an already-completed game's balance. Completion
  // rewards below remain idempotent per lesson.
  if (starsEarned < 0) {
    currentProgress.stars = Math.max(0, currentProgress.stars + starsEarned)
    save(gameId, currentProgress)
    return currentProgress
  }
  
  if (!currentProgress.completedLessons.includes(lessonId)) {
    currentProgress.completedLessons.push(lessonId)
    currentProgress.stars += starsEarned
    currentProgress.exp += expEarned
    currentProgress.dailyProgress += expEarned
    
    // Level up logic
    const newLevel = Math.floor(currentProgress.exp / 100) + 1
    if (newLevel > currentProgress.level) {
      currentProgress.level = newLevel
    }
  }

  save(gameId, currentProgress)
  return currentProgress
}
