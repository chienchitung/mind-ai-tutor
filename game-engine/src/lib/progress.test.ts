// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { fileProgressUnder, getProgress, mergeCompletedLessons, progressOwner, resetProgress, updateLessonProgress, wholeGameTimeKnown } from './progress'

const GAME = 'g1'
const signIn = (id: string | null) => {
  if (id === null) window.localStorage.removeItem(`game:${GAME}:student_id`)
  else window.localStorage.setItem(`game:${GAME}:student_id`, id)
}

describe('progress per student', () => {
  beforeEach(() => window.localStorage.clear())

  it('keeps each student on a shared browser apart', () => {
    signIn('amy')
    updateLessonProgress('l0', 10, 20, GAME)
    signIn('ben')
    expect(getProgress(GAME).completedLessons).toEqual([])
    updateLessonProgress('l0', 10, 20, GAME)
    updateLessonProgress('l1', 10, 20, GAME)
    signIn('amy')
    expect(getProgress(GAME).completedLessons).toEqual(['l0'])
  })

  it('gives progress saved before it had an owner to the student signed in now', () => {
    window.localStorage.setItem(`game:${GAME}:excel_master_progress`, JSON.stringify({ ...getProgress(GAME), completedLessons: ['l0'], stars: 10 }))
    signIn('amy')
    expect(getProgress(GAME)).toMatchObject({ completedLessons: ['l0'], stars: 10 })
    expect(window.localStorage.getItem(`game:${GAME}:excel_master_progress`)).toBeNull()
  })

  it('files ownerless progress under the previous student before another signs in', () => {
    window.localStorage.setItem(`game:${GAME}:excel_master_progress`, JSON.stringify({ ...getProgress(GAME), completedLessons: ['l0', 'l1'] }))
    signIn('amy')
    fileProgressUnder(GAME, 'amy')
    signIn('ben')
    expect(getProgress(GAME).completedLessons).toEqual([])
    signIn('amy')
    expect(getProgress(GAME).completedLessons).toEqual(['l0', 'l1'])
  })

  it('resets only the signed-in student', () => {
    signIn('amy'); updateLessonProgress('l0', 10, 20, GAME)
    signIn('ben'); updateLessonProgress('l0', 10, 20, GAME)
    resetProgress(GAME)
    expect(getProgress(GAME).completedLessons).toEqual([])
    signIn('amy')
    expect(getProgress(GAME).completedLessons).toEqual(['l0'])
  })
})

describe('mergeCompletedLessons', () => {
  beforeEach(() => { window.localStorage.clear(); signIn('amy') })
  const rewards = () => ({ starsPerLesson: 10, xpPerLesson: 20, owner: progressOwner(GAME) })

  it('adds lessons completed elsewhere with the usual rewards, once', () => {
    updateLessonProgress('l0', 10, 20, GAME)
    const merged = mergeCompletedLessons(['l0', 'l1', 'l2', 'l2'], rewards(), GAME)!
    expect(merged.completedLessons).toEqual(['l0', 'l1', 'l2'])
    expect(merged).toMatchObject({ stars: 30, exp: 60 })
    expect(getProgress(GAME)).toMatchObject({ completedLessons: ['l0', 'l1', 'l2'], stars: 30 })
    // Nothing new: unchanged
    expect(mergeCompletedLessons(['l1'], rewards(), GAME)).toMatchObject({ stars: 30, exp: 60 })
  })

  it('levels up as experience is added', () => {
    const merged = mergeCompletedLessons(['a', 'b', 'c', 'd', 'e', 'f'], rewards(), GAME)!
    expect(merged.level).toBe(2)
  })

  it('drops completions that arrive after another student signed in', () => {
    const forAmy = rewards()
    signIn('ben')
    expect(mergeCompletedLessons(['l0', 'l1'], forAmy, GAME)).toBeNull()
    expect(getProgress(GAME).completedLessons).toEqual([])
    signIn('amy')
    expect(getProgress(GAME).completedLessons).toEqual([])
  })

  it('drops completions that arrive after the class assignment changed', () => {
    const before = rewards()
    window.localStorage.setItem(`game:${GAME}:game_assignment_id`, 'class-b')
    expect(mergeCompletedLessons(['l0'], before, GAME)).toBeNull()
  })

  it('marks the intro done, without rewards, once any later lesson is', () => {
    const merged = mergeCompletedLessons(['l1'], { ...rewards(), impliedLessonIds: ['intro'] }, GAME)!
    expect(merged.completedLessons).toEqual(['intro', 'l1'])
    expect(merged).toMatchObject({ stars: 10, exp: 20 })
    expect(mergeCompletedLessons([], { ...rewards(), impliedLessonIds: ['intro'] }, GAME)?.completedLessons).toEqual(['intro', 'l1'])
  })

  it('marks the whole-game time unknown once lessons come from elsewhere, until reset', () => {
    expect(wholeGameTimeKnown(GAME)).toBe(true)
    mergeCompletedLessons([], { ...rewards(), impliedLessonIds: ['intro'] }, GAME)
    expect(wholeGameTimeKnown(GAME)).toBe(true)
    mergeCompletedLessons(['l1'], rewards(), GAME)
    expect(wholeGameTimeKnown(GAME)).toBe(false)
    signIn('ben')
    expect(wholeGameTimeKnown(GAME)).toBe(true)
    signIn('amy')
    resetProgress(GAME)
    expect(wholeGameTimeKnown(GAME)).toBe(true)
  })
})
