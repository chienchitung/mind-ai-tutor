'use client'

import { useEffect, useRef, useState } from 'react'
import { Music2, Pause, RotateCw, Volume1, VolumeX } from 'lucide-react'
import { gameAssetPath } from '../../lib/game-asset-path'
import type { GameVisualTemplate } from '../../types/game'

const TITLES: Record<GameVisualTemplate, string> = {
  discovery: '海風領航',
  'neo-brutal': '拼拼跳跳',
  arcade: '霓虹接力',
  'forest-camp': '松針小徑',
  'arcane-archive': '星圖密語',
  'orbital-lab': '失重軌道',
  'city-district': '午後轉乘',
  'story-gallery': '畫框裡的信',
}

const VOLUME_KEY = 'quest-island-music:volume'
function readVolume() {
  try {
    const value = window.localStorage.getItem(VOLUME_KEY)
    if (value && Number(value) >= 0 && Number(value) <= 100) return Number(value)
  } catch { /* Storage is optional. */ }
  return 35
}

// One context per active map. Suspending it keeps the position in the loop.
function createPlayer(volume: number) {
  const context = new AudioContext()
  const gain = context.createGain()
  gain.gain.value = volume / 100
  gain.connect(context.destination)
  const request = new AbortController()
  return {
    context, gain,
    async load(template: GameVisualTemplate) {
      const { signal } = request
      const response = await fetch(gameAssetPath(`/island/music/${template}.mp3`), { signal })
      if (!response.ok) throw new Error('Music unavailable')
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      if (signal.aborted) return
      const source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.connect(gain)
      source.start()
    },
    dispose() {
      request.abort()
      void context.close().catch(() => {})
    },
  }
}

export function IslandMusic({ template }: { template: GameVisualTemplate }) {
  const player = useRef<ReturnType<typeof createPlayer> | null>(null)
  const [state, setState] = useState<'paused' | 'loading' | 'playing' | 'error'>('paused')
  const [volume, setVolume] = useState(readVolume)
  const playing = state === 'playing'
  const loading = state === 'loading'
  const failed = state === 'error'
  const title = TITLES[template]

  useEffect(() => {
    const active = player.current
    if (!active || !playing) return
    const sync = () => {
      const transition = document.hidden ? active.context.suspend() : active.context.resume()
      void transition.catch(() => { if (active === player.current) setState('paused') })
    }
    if (document.hidden) sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [playing])

  useEffect(() => () => {
    player.current?.dispose()
    player.current = null
  }, [])

  const toggle = async () => {
    if (loading) {
      player.current?.dispose()
      player.current = null
      setState('paused')
      return
    }
    let active = player.current
    try {
      if (active && playing) {
        setState('paused')
        await active.context.suspend()
        return
      }
      // Browsers require creation/resume inside the click. No downloads before this point.
      const firstPlay = !active
      active ??= createPlayer(volume)
      player.current = active
      setState('loading')
      await Promise.all([active.context.resume(), firstPlay && active.load(template)])
      if (player.current === active) setState('playing')
    } catch {
      if (active !== player.current) return
      active?.dispose()
      player.current = null
      setState('error')
    }
  }

  const changeVolume = (value: number) => {
    setVolume(value)
    const active = player.current
    if (active) active.gain.gain.setTargetAtTime(value / 100, active.context.currentTime, 0.015)
    try { window.localStorage.setItem(VOLUME_KEY, String(value)) } catch { /* preference only */ }
  }
  const action = failed ? '重試' : loading ? '取消載入' : playing ? '暫停' : '播放'
  const Icon = failed ? RotateCw : playing || loading ? Pause : Music2
  const Volume = volume ? Volume1 : VolumeX
  return <div className="island-music">
    <button type="button" className="island-control" onClick={toggle}
      aria-label={`${action}配樂《${title}》`} title={`${action}配樂《${title}》`}>
      <Icon size={16} aria-hidden="true" />
      {failed ? '重試' : loading ? '載入中' : playing ? '暫停' : '配樂'}
      <span className="island-track">{title}</span>
    </button>
    <label className="island-volume">
      <Volume size={18} aria-hidden="true" />
      <input type="range" min="0" max="100" value={volume} aria-label="配樂音量" aria-valuetext={`${volume}%`}
        onChange={event => changeVolume(event.target.valueAsNumber)} />
    </label>
    {failed && <span role="alert">配樂載入失敗</span>}
  </div>
}
