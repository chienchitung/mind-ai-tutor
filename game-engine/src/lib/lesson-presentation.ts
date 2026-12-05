export type LessonStage = 'working' | 'retry' | 'complete' | 'review'

export function lessonStage(wasCompletedOnEntry: boolean, submitted: boolean, correct: boolean): LessonStage {
  if (wasCompletedOnEntry) return 'review'
  if (!submitted) return 'working'
  return correct ? 'complete' : 'retry'
}

export const lessonLearningFlows = ['challenge_first', 'content_first'] as const
export type LessonLearningFlow = typeof lessonLearningFlows[number]
export const lessonChallengeTypes = ['standard', 'discussion'] as const
export type LessonChallengeType = typeof lessonChallengeTypes[number]
export const DISCUSSION_RESPONSE_MAX_LENGTH = 2_000
type LessonTab = 'content' | 'practice' | 'game'

export function readLessonChallengeType(value: unknown): LessonChallengeType {
  return value === 'discussion' ? 'discussion' : 'standard'
}

export function readLearningFlow(value: unknown): LessonLearningFlow | undefined {
  return value === 'challenge_first' || value === 'content_first' ? value : undefined
}

export function lessonTabs(args: {
  intro: boolean
  final: boolean
  flow?: LessonLearningFlow
  interactive: boolean
  challengeType?: LessonChallengeType
}): readonly [LessonTab, ...LessonTab[]] {
  const { intro, final, flow, interactive, challengeType } = args
  if (intro) return challengeType === 'discussion' ? ['content', 'practice'] : ['content']
  const challenge = final && interactive ? 'game' : 'practice'
  const contentFirst = flow ? flow === 'content_first' : final && !interactive
  return contentFirst ? ['content', challenge] : [challenge, 'content']
}

/** Accept a public HTTPS link. Canva's public view URL also needs its embed parameter. */
export function interactiveMaterialUrl(value?: string | null): string | null {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password) return null
    if ((url.hostname === 'www.canva.com' || url.hostname === 'canva.com') &&
        /^\/design\/[^/]+(?:\/[^/]+)?\/view\/?$/.test(url.pathname) && !url.searchParams.has('embed')) {
      url.searchParams.append('embed', '')
    }
    return url.href
  } catch {
    return null
  }
}

export function mentorGreeting(lessonTitle?: string, greeting?: string, mentorName = '洛奇', greetingLead = '我們先看看已知線索，再決定下一步。') {
  return greeting?.trim() || (lessonTitle
    ? `我是${mentorName}，你的 AI 學習夥伴。關於「${lessonTitle}」，${greetingLead}`
    : `我是${mentorName}，你的 AI 學習夥伴。${greetingLead}`)
}

export const mentorPrompts = [
  { label: '看懂題目', prompt: '請幫我釐清這一題的目標與已知條件，先不要直接提供答案。' },
  { label: '提醒方向', prompt: '請給我一個解題方向或關鍵概念，讓我先自己試試看。' },
  { label: '檢查想法', prompt: '請協助我檢查解題想法。我目前的思路是：' },
] as const

export const introMentorPrompts = [
  { label: '整理重點', prompt: '請幫我用三個重點整理這堂前導課程，先不要加入教材以外的內容。' },
  { label: '舉個例子', prompt: '請針對這堂前導課程最重要的概念，給我一個簡短例子。' },
  { label: '測驗一下', prompt: '請根據這堂前導課程問我一個小問題，先不要公布答案。' },
] as const
