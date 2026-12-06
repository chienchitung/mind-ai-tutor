// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { Lesson } from '../../types/lesson'
import type { IslandMarkerPreviewSource } from './IslandScene'

const scene = vi.hoisted(() => ({ props: null as null | {
  selected: number
  movement: { to: number; focus: boolean }
  celebrate: number | null
  onSelect: (i: number) => void
  onActivate: (i: number, marker: HTMLButtonElement, touch: boolean) => void
  markerPreview?: {
    show: (i: number, marker: HTMLButtonElement, source: IslandMarkerPreviewSource) => void
    hide: (marker: HTMLButtonElement, source: IslandMarkerPreviewSource) => void
  }
  onMoveKey: (key: string) => void
  onCelebrate: () => void
  onReady: () => void
} }))
const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
// The 3D scene is replaced by a stub that records what the map asks of it.
vi.mock('next/dynamic', () => ({ default: () => (props: NonNullable<typeof scene.props>) => { scene.props = props; return null } }))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))
// eslint-disable-next-line import/first
import { IslandMap } from './IslandMap'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const lessons: Lesson[] = Array.from({ length: 6 }, (_, n) => ({ lesson_id: `l${n}`, title: `第 ${n} 關`, description: '', content: '', number: n }))
let container: HTMLDivElement, root: Root
beforeEach(() => { push.mockClear(); window.localStorage.clear(); container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container) })
afterEach(() => { act(() => root.unmount()); container.remove(); vi.unstubAllGlobals() })

describe('IslandMap player', () => {
  const button = (label: string) => Array.from(container.querySelectorAll('button')).find(item => item.textContent === label)
  const renderReady = () => {
    act(() => root.render(<IslandMap template="discovery" lessons={lessons} completedLessons={['l0', 'l1']} signedIn href={id => `/x/${id}`} onUnavailable={() => {}} />))
    act(() => scene.props!.onReady())
  }
  const expand = async () => {
    const map = container.querySelector('.island-map')!
    const control = container.querySelector<HTMLButtonElement>('.island-fullscreen')!
    Object.defineProperty(map, 'requestFullscreen', { value: vi.fn().mockRejectedValue(new Error('not available')) })
    await act(async () => { control.click() })
    return { map, control }
  }

  it('previews the selected stop with keyboard navigation and moves only when asked', () => {
    renderReady()
    expect(scene.props).toMatchObject({ selected: 2, movement: { to: 2, focus: false } })
    act(() => scene.props!.onSelect(0))
    expect(scene.props).toMatchObject({ selected: 0, movement: { to: 2, focus: false } })
    act(() => button('前往此關')!.click())
    expect(scene.props).toMatchObject({ selected: 0, movement: { to: 0, focus: true } })
    expect(container.querySelector('.island-card a')?.getAttribute('href')).toBe('/x/l0')
    act(() => scene.props!.onSelect(4))
    expect(scene.props).toMatchObject({ selected: 4, movement: { to: 0 } })
    expect(button('前往此關')).toBeUndefined()
    expect(container.textContent).toContain('先完成「第 3 關」')
    expect(push).not.toHaveBeenCalled()
  })

  it('opens the task on activation of an available marker and previews a locked one', () => {
    renderReady()
    const marker = document.createElement('button')
    act(() => scene.props!.onActivate(4, marker, false))
    expect(push).not.toHaveBeenCalled()
    expect(container.textContent).toContain('先完成「第 3 關」')
    act(() => scene.props!.onActivate(0, marker, false))
    expect(push).toHaveBeenCalledExactlyOnceWith('/x/l0')
  })

  it('fills the viewport when fullscreen is unavailable and exits with Escape', async () => {
    renderReady()
    const { map, control } = await expand()
    expect(map.classList.contains('is-viewport-fullscreen')).toBe(true)
    expect(control.textContent).toBe('退出全螢幕')
    expect(container.querySelector('.island-toolbar')).toBeNull()
    expect(container.querySelector('.island-card')).toBeNull()
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    expect(map.classList.contains('is-viewport-fullscreen')).toBe(false)
    expect(control.textContent).toBe('全螢幕')
    expect(container.querySelector('.island-card')).not.toBeNull()
  })

  it('previews a fullscreen marker without moving the avatar or opening the lesson', async () => {
    renderReady()
    await expand()
    const marker = document.createElement('button')
    act(() => scene.props!.markerPreview!.show(4, marker, 'pointer'))
    expect(container.querySelector('[role="tooltip"]')?.textContent).toContain('先完成「第 3 關」')
    expect(scene.props).toMatchObject({ selected: 2, movement: { to: 2 } })
    expect(push).not.toHaveBeenCalled()
    act(() => scene.props!.markerPreview!.hide(marker, 'pointer'))
    expect(container.querySelector('[role="tooltip"]')).toBeNull()
  })

  it('requires a second tap on the same unlocked fullscreen marker to enter', async () => {
    renderReady()
    await expand()
    const marker = document.createElement('button')
    const otherMarker = document.createElement('button')
    act(() => scene.props!.onActivate(4, otherMarker, true))
    act(() => scene.props!.onActivate(4, otherMarker, true))
    expect(push).not.toHaveBeenCalled()
    act(() => scene.props!.onActivate(0, marker, true))
    expect(container.querySelector('[role="tooltip"]')?.textContent).toContain('第 0 關')
    expect(push).not.toHaveBeenCalled()
    act(() => scene.props!.onActivate(0, marker, true))
    expect(push).toHaveBeenCalledExactlyOnceWith('/x/l0')
  })

  it('moves from the avatar target with arrow keys and returns to current progress', () => {
    renderReady()
    act(() => scene.props!.onSelect(4))
    act(() => scene.props!.onMoveKey('ArrowLeft'))
    expect(scene.props).toMatchObject({ selected: 1, movement: { to: 1 } })
    act(() => scene.props!.onMoveKey('ArrowDown'))
    act(() => scene.props!.onMoveKey('ArrowRight'))
    expect(scene.props).toMatchObject({ selected: 2, movement: { to: 2 } })
    act(() => scene.props!.onMoveKey('ArrowUp'))
    act(() => button('回到目前關卡')!.click())
    expect(scene.props).toMatchObject({ selected: 2, movement: { to: 2, focus: true } })
  })

  it('previews stops that are outside the visible mobile markers', () => {
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: media.includes('max-width'), addEventListener() {}, removeEventListener() {},
    }))
    renderReady()
    const list = container.querySelector('select')!
    expect(list.options).toHaveLength(6)
    act(() => {
      list.value = '5'
      list.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(scene.props).toMatchObject({ selected: 5, movement: { to: 2 } })
  })
})

describe('IslandMap unlock celebration', () => {
  const render = (completed: string[], signedIn = true) =>
    act(() => root.render(<IslandMap template="discovery" gameId="g" lessons={lessons} completedLessons={completed} signedIn={signedIn} href={id => `/x/${id}`} onUnavailable={() => {}} />))

  it('walks from the stop last seen to the newly opened one, then announces it', () => {
    vi.useFakeTimers()
    try {
      window.localStorage.setItem('game:g:island_seen_stop', '1')
      render(['l0', 'l1'])
      expect(scene.props).toMatchObject({ movement: { to: 1 }, celebrate: 2, selected: 2 })
      // A slow model download: nothing moves, and nothing is remembered, until the island shows
      act(() => { vi.advanceTimersByTime(5000) })
      expect(scene.props).toMatchObject({ movement: { to: 1 } })
      expect(window.localStorage.getItem('game:g:island_seen_stop')).toBe('1')
      act(() => scene.props!.onReady())
      act(() => { vi.advanceTimersByTime(800) })
      expect(scene.props).toMatchObject({ movement: { to: 2 }, celebrate: 2 })
      expect(window.localStorage.getItem('game:g:island_seen_stop')).toBe('2')
      act(() => scene.props!.onCelebrate())
      expect(container.querySelector('[role="status"]')?.textContent).toContain('新關卡解鎖：第 2 關')
      act(() => { vi.advanceTimersByTime(5000) })
      expect(container.querySelector('.island-unlock')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not celebrate on the first visit or before signing in', () => {
    render(['l0', 'l1'])
    expect(scene.props).toMatchObject({ movement: { to: 2 }, celebrate: null })
    act(() => root.unmount()); root = createRoot(container)
    window.localStorage.clear()
    window.localStorage.setItem('game:g:island_seen_stop', '0')
    render(['l0', 'l1'], false)
    expect(scene.props).toMatchObject({ celebrate: null })
  })

  it('describes the island for screen readers', () => {
    render(['l0', 'l1'])
    const stage = container.querySelector('.island-stage')!
    const summary = document.getElementById(stage.getAttribute('aria-describedby')!)
    expect(summary?.textContent).toMatch(/共 6 站，已完成 2 站，目前在「.*第 2 關」/)
  })
})

describe('IslandMap controls hint', () => {
  const render = () => act(() => root.render(<IslandMap template="discovery" gameId="g" lessons={lessons} completedLessons={[]} signedIn href={id => `/x/${id}`} onUnavailable={() => {}} />))
  const button = (text: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes(text) || b.getAttribute('aria-label') === text)

  it('shows how to move until closed, then stays behind the help button', () => {
    render()
    expect(container.querySelector('.island-hint')?.textContent).toContain('直接進入任務')
    expect(container.querySelector('.island-hint')?.textContent).toContain('Tab')
    act(() => button('知道了')!.click())
    expect(container.querySelector('.island-hint')).toBeNull()
    expect(window.localStorage.getItem('quest-island-hint:dismissed')).toBe('1')
    act(() => root.unmount()); root = createRoot(container)
    render()
    expect(container.querySelector('.island-hint')).toBeNull()
    act(() => button('3D 地圖操作說明')!.click())
    expect(container.querySelector('.island-hint')).not.toBeNull()
  })
})
