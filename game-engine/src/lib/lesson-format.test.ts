import { describe, expect, it } from 'vitest'
import { formatExerciseContent, formatExplanation, tutorReply } from './lesson-format'

describe('lesson text formatting', () => {
  it('restores escaped line breaks in a Markdown table', () => {
    expect(formatExerciseContent('| A | B |\\n|---|---|\\n| 1 | 2 |')).toBe('| A | B |\n|---|---|\n| 1 | 2 |')
    expect(formatExerciseContent('說明\\n\\n| A |\\n|---|')).toBe('說明\n\n| A |\n|---|')
  })

  it('breaks numbered lists and shows Excel functions as code in a question', () => {
    expect(formatExerciseContent('步驟：\\n1.輸入=SUM(A1:A5)')).toBe('步驟：\n1. 輸入=`SUM(`A1:A5`)')
  })

  it('shows whole Excel formulas as code in an explanation', () => {
    expect(formatExplanation('答案是 =SUM(A1:A5)\\n2.再檢查')).toBe('答案是 `=SUM(A1:A5)`\n2. 再檢查')
    expect(formatExplanation('')).toBe('')
  })
})

describe('tutor reply text', () => {
  it('uses the tutor answer, or explains the daily cap, the per-minute limit and other failures', () => {
    expect(tutorReply(true, { response: '提示' })).toBe('提示')
    expect(tutorReply(true, null)).toContain('系統錯誤')
    expect(tutorReply(false, { error: 'DAILY_LIMIT' })).toContain('今天先休息一下吧')
    expect(tutorReply(false, { error: 'RATE_LIMITED' })).toContain('問得有點快喔')
    expect(tutorReply(false, { error: 'AI_FAILED' })).toContain('系統錯誤')
  })
})
