import { describe, expect, it } from 'vitest'
import { GAME_VISUAL_TEMPLATES } from '../types/game'
import { GAME_MENTORS, mentorForTemplate } from './mentor'

describe('template mentors', () => {
  it('gives every visual template a distinct identity and local avatar', () => {
    const mentors = GAME_VISUAL_TEMPLATES.map(mentorForTemplate)

    expect(new Set(mentors.map(mentor => mentor.name)).size).toBe(GAME_VISUAL_TEMPLATES.length)
    expect(new Set(mentors.map(mentor => mentor.avatarPath)).size).toBe(GAME_VISUAL_TEMPLATES.length)
    for (const mentor of mentors) {
      expect(mentor.avatarPath).toMatch(/^\/avatars\/mentor-.+\.webp$/)
      expect(mentor.role).not.toBe('')
      expect(mentor.greetingLead).not.toBe('')
    }
  })

  it('keeps discovery as the legacy-safe default', () => {
    expect(mentorForTemplate()).toBe(GAME_MENTORS.discovery)
  })
})
