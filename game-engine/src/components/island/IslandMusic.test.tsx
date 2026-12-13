// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GAME_VISUAL_TEMPLATES, type GameVisualTemplate } from '../../types/game'
import { IslandMusic } from './IslandMusic'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const source = { connect: vi.fn(), start: vi.fn(), loop: false }
const gain = { value: 0, setTargetAtTime: vi.fn() }
const suspend = vi.fn(async () => {})
const resume = vi.fn(async () => {})
const close = vi.fn(async () => {})
const request = vi.fn()
let root: Root
const container = document.createElement('div')
const render = (template: GameVisualTemplate) =>
  act(() => root.render(<IslandMusic key={template} template={template} />))
const click = () => act(async () => { container.querySelector('button')!.click() })

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  vi.stubGlobal('AudioContext', class {
    createGain() { return { gain, connect: vi.fn() } }
    createBufferSource() { return source }
    decodeAudioData = vi.fn(async () => ({}))
    suspend = suspend
    resume = resume
    close = close
  })
  vi.stubGlobal('fetch', request.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }))
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each(GAME_VISUAL_TEMPLATES)('loads only the matching %s loop on demand', async template => {
  render(template)
  expect(request).not.toHaveBeenCalled()
  await click()
  expect(existsSync(`public/island/music/${template}.mp3`)).toBe(true)
  expect(request).toHaveBeenCalledExactlyOnceWith(`/games/island/music/${template}.mp3`, expect.anything())
  expect(source.loop).toBe(true)
  expect(source.start).toHaveBeenCalledOnce()
})

it('pauses when hidden, respects a manual pause and keeps volume across maps', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const visibility = (value: boolean) => {
    hidden.mockReturnValue(value)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  }
  window.localStorage.setItem('quest-island-music:volume', '24')
  render('discovery')
  await click()
  expect(gain.value).toBe(.24)
  visibility(true)
  expect(suspend).toHaveBeenCalledOnce()
  visibility(false)
  expect(resume).toHaveBeenCalledTimes(2)
  await click()
  visibility(true)
  visibility(false)
  expect(resume).toHaveBeenCalledTimes(2)
  await click()
  expect(source.start).toHaveBeenCalledOnce()
  render('arcade')
  expect(close).toHaveBeenCalledOnce()
  expect(request).toHaveBeenCalledOnce()
})

it('can retry a missing track and cancels pending work on exit', async () => {
  request.mockResolvedValueOnce({ ok: false })
  render('forest-camp')
  await click()
  expect(container.querySelector('[role="alert"]')).toBeTruthy()
  expect(close).toHaveBeenCalledOnce()
  request.mockReturnValueOnce(new Promise(() => {}))
  await click()
  const { signal } = request.mock.calls[1][1]
  render('story-gallery')
  expect(signal.aborted).toBe(true)
  expect(close).toHaveBeenCalledTimes(2)
  expect(source.start).not.toHaveBeenCalled()
})
