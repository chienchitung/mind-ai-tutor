import { describe, expect, it } from 'vitest'
import { interactiveMaterialUrl, lessonTabs, mentorGreeting } from './lesson-presentation'

describe('lessonTabs', () => {
  it('honors the teacher-selected flow for standard lessons', () => {
    expect(lessonTabs({ intro: false, final: false, interactive: false, flow: 'challenge_first' })).toEqual(['practice', 'content'])
    expect(lessonTabs({ intro: false, final: false, interactive: true, flow: 'content_first' })).toEqual(['content', 'practice'])
  })

  it('provides the content and final answer for a text-only final', () => {
    expect(lessonTabs({ intro: false, final: true, interactive: false })).toEqual(['content', 'practice'])
    expect(lessonTabs({ intro: false, final: true, interactive: false, flow: 'challenge_first' })).toEqual(['practice', 'content'])
  })

  it('adds the interactive final workspace and follows the configured order', () => {
    expect(lessonTabs({ intro: false, final: true, interactive: true })).toEqual(['game', 'content'])
    expect(lessonTabs({ intro: false, final: true, interactive: true, flow: 'content_first' })).toEqual(['content', 'game'])
  })
})

describe('interactiveMaterialUrl', () => {
  it('embeds public Canva view links and retains Genially links', () => {
    const canva = 'https://www.canva.com/design/ABC/public-view/view'
    expect(interactiveMaterialUrl(canva)).toBe(canva + '?embed=')
    expect(interactiveMaterialUrl(canva + '?embed')).toBe(canva + '?embed')
    expect(interactiveMaterialUrl(' https://view.genially.com/ABC ')).toBe('https://view.genially.com/ABC')
  })

  it('accepts only HTTPS material links without credentials', () => {
    expect(interactiveMaterialUrl(null)).toBeNull()
    expect(interactiveMaterialUrl('javascript:alert(1)')).toBeNull()
    expect(interactiveMaterialUrl('https://user:secret@www.canva.com')).toBeNull()
  })
})

describe('mentorGreeting', () => {
  it('uses the active mentor identity and voice', () => {
    expect(mentorGreeting('樞紐分析', undefined, '尼克斯', '先讀懂規則。')).toBe('我是尼克斯，你的 AI 學習夥伴。關於「樞紐分析」，先讀懂規則。')
  })

  it('preserves a teacher-authored opening message', () => {
    expect(mentorGreeting('樞紐分析', '先找出資料欄位', '尼克斯')).toBe('先找出資料欄位')
  })
})
