// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
vi.mock('next/link', () => ({ default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => <a href={href} className={className}>{children}</a> }))
// eslint-disable-next-line import/first
import { LessonRewardDialog } from './LessonRewardDialog'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.innerHTML = ''
})

const render = (props: Partial<Parameters<typeof LessonRewardDialog>[0]> = {}) => {
  const onClaim = vi.fn()
  const container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<LessonRewardDialog open onOpenChange={() => {}}
    completedLessons={[{ lesson_id: 'l1', title: 'SUM 函數' }, { lesson_id: 'l2', title: 'IF 函數' }]}
    completionTime="5分3秒" playerRank={2}
    leaderboardStats={{ total_participants: 8, fastest_time: '3分0秒', average_time: '6分0秒' }}
    claimCost={50} stars={60} homeHref="/g" homeLabel="返回地圖" onClaim={onClaim} {...props} />))
  return { onClaim }
}

describe('LessonRewardDialog', () => {
  it('lists completed lessons, the time record and the stars', () => {
    render({ completionMessage: '旅程完成！' })
    const text = document.body.textContent ?? ''
    expect(text).toContain('旅程完成！')
    expect(text).toContain('SUM 函數')
    expect(text).toContain('IF 函數')
    expect(text).toContain('完成時間：5分3秒')
    expect(text).toContain('第 2 名')
    expect(text).toContain('您可以使用 50 顆星星兌換特別獎勵。')
    expect(document.querySelector('a[href="/g"]')?.textContent).toBe('返回地圖')
  })

  it('claims the reward when the student has enough stars', () => {
    const { onClaim } = render()
    const button = Array.from(document.querySelectorAll('button')).find(b => b.textContent === '兌換獎勵')!
    act(() => button.click())
    expect(onClaim).toHaveBeenCalledTimes(1)
  })

  it('disables the claim without enough stars and hides the time record when there is none', () => {
    render({ stars: 10, completionTime: null })
    const button = Array.from(document.querySelectorAll('button')).find(b => b.textContent === '星星不足')!
    expect(button.disabled).toBe(true)
    expect(document.body.textContent).not.toContain('完成時間')
  })
})
