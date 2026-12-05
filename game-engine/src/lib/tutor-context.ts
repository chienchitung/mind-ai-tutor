export const MAX_TUTOR_LESSON_CHARS = 30_000

export interface ChatContext {
  context: { content: string; isUser: boolean }[]
  lessonInfo: string
  gameId?: string
  gameTitle?: string
  tutorPrompt?: string
}

interface TutorLesson {
  title?: string
  description?: string
  objective?: string
  materials: (string | null | undefined)[]
  hasInteractiveMaterial: boolean
  question?: string
  discussion?: boolean
  solved?: { answer: string; explanation: string | null }
}

function materialExcerpt(material: string, question: string, limit: number) {
  if (material.length <= limit) return material

  const heading = '（教材較長，以下為節錄）\n'
  const budget = limit - heading.length
  // Keep the start of the lesson and prioritize sections that match the student's question.
  if (typeof Intl.Segmenter !== 'function') return heading + material.slice(0, budget)
  const terms = Array.from(new Intl.Segmenter('zh-Hant', { granularity: 'word' }).segment(question.toLowerCase()))
    .filter(token => token.isWordLike && token.segment.length > 1)
    .map(token => token.segment)
  if (!terms.length) return heading + material.slice(0, budget)

  const chunks = material.match(/[\s\S]{1,1800}(?:\n|$)|[\s\S]{1800}/g) ?? []
  const ranked = chunks.map((text, index) => {
    const normalized = text.toLowerCase()
    return { index, text, score: terms.filter(term => normalized.includes(term)).length }
  }).sort((a, b) => b.score - a.score || a.index - b.index)

  const first = chunks[0] ?? ''
  const chosen = new Map([[0, first]])
  let remaining = budget - first.length
  for (const chunk of ranked) {
    if (chunk.index !== 0 && chunk.text.length + 2 <= remaining) {
      chosen.set(chunk.index, chunk.text)
      remaining -= chunk.text.length + 2
    }
  }
  return heading + Array.from(chosen.entries()).sort((a, b) => a[0] - b[0]).map(([, text]) => text).join('\n\n')
}

export function tutorLessonInfo(lesson: TutorLesson, studentQuestion: string) {
  const description = [
    `關卡名稱：${lesson.title?.slice(0, 300) || '目前關卡'}`,
    lesson.description && `關卡簡介：${lesson.description.slice(0, 600)}`,
    lesson.objective && `學習目標：${lesson.objective.slice(0, 400)}`,
    lesson.hasInteractiveMaterial && '本關有外部互動教材。下方僅提供本平台儲存的文字，未提供的外部頁面內容無法讀取。',
  ].filter(Boolean).join('\n')
  const challenge = [
    lesson.question && `【${lesson.discussion ? '開放討論題' : '挑戰題'}】\n${lesson.question.slice(0, 6_000)}`,
    lesson.solved?.answer && `學生已答對的答案：${lesson.solved.answer.slice(0, 1_800)}`,
    lesson.solved?.explanation && `解釋：${lesson.solved.explanation.slice(0, 2_000)}`,
  ].filter(Boolean).join('\n')
  const materials = Array.from(new Set(lesson.materials.map(source => source?.trim()).filter(Boolean))).join('\n\n')
  const budget = MAX_TUTOR_LESSON_CHARS - description.length - challenge.length - 30
  const material = materials ? materialExcerpt(materials, studentQuestion, budget) : '本關未提供教材文字。'

  return [description, `【學習內容】\n${material}`, challenge].filter(Boolean).join('\n\n')
}
