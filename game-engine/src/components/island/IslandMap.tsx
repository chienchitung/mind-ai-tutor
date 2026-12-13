'use client'

import { Component, Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { ChevronRight, CircleHelp, LocateFixed, LockKeyhole, Maximize, Minimize, PartyPopper, X } from 'lucide-react'
import type { GameVisualTemplate } from '../../types/game'
import type { Lesson } from '../../types/lesson'
import { canEnterLesson } from '../../lib/mission'
import { experienceForTemplate } from '../../lib/template-experience'
import { ISLAND_THEMES } from '../../lib/island/themes'
import { regionOf } from '../../lib/island/layout'
import { IslandMusic } from './IslandMusic'
import type { IslandMarkerPreviewSource, IslandSceneStop } from './IslandScene'
import { readSeenStop, rememberSeenStop, unlockFrom } from '../../lib/island/celebration'
import { islandSummary, stopForKey } from '../../lib/island/keyboard'

// WebGL only exists in the browser, and three.js is large: load it on demand.
const IslandScene = dynamic(() => import('./IslandScene'), { ssr: false, loading: () => <IslandLoading /> })

function IslandLoading() {
  return <div className="island-loading" role="status">3D 地圖載入中…</div>
}

const HINT_KEY = 'quest-island-hint:dismissed'

/**
 * How to move around the island: shown until the student closes it, then one tap away behind a
 * help button. The keyboard line only appears on devices with a mouse (a keyboard is likely).
 */
function IslandHint({ fullscreen, name }: { fullscreen: boolean; name: string }) {
  const [open, setOpen] = useState(() => {
    try { return window.localStorage.getItem(HINT_KEY) !== '1' } catch { return true }
  })
  const close = () => {
    setOpen(false)
    try { window.localStorage.setItem(HINT_KEY, '1') } catch { /* preference only */ }
  }
  if (!open) return <button type="button" className="island-hint-toggle" aria-label={`${name}操作說明`} aria-expanded={false} onClick={() => setOpen(true)}><CircleHelp size={18} aria-hidden="true" /></button>
  return <div className="island-hint" role="note" aria-label={`${name}操作說明`}>
    {fullscreen ? <>
      <p className="island-hint-pointer">將游標移到關卡標記查看資訊，點選已開放的關卡開始任務。</p>
      <p className="island-hint-touch">點一下關卡標記查看資訊，再點同一個已開放的關卡開始任務。</p>
    </> : <p>點選已開放的關卡標記，直接進入任務。</p>}
    <p className="island-hint-keys">點一下 3D 畫面，再用 <kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> 移動。按 <kbd>Tab</kbd> 可切換到關卡標記。</p>
    <p className="island-hint-drag">拖曳可以轉動視角，滾輪或兩指可以縮放。</p>
    <button type="button" className="island-hint-close" onClick={close}><X size={14} aria-hidden="true" />知道了</button>
  </div>
}

interface StopPreview {
  index: number
  marker: HTMLButtonElement
  source: IslandMarkerPreviewSource | 'touch'
}

/** Follow the projected marker while the 3D camera moves and keep the card within the stage. */
function IslandPreviewCard({ id, marker, children }: { id: string; marker: HTMLButtonElement; children: ReactNode }) {
  const cardRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const card = cardRef.current
    const stage = card?.parentElement
    if (!card || !stage) return

    let frame: number
    const position = () => {
      const area = stage.getBoundingClientRect()
      const badge = marker.getBoundingClientRect()
      const onScreen = badge.width > 0 && badge.right >= area.left && badge.left <= area.right &&
        badge.bottom >= area.top && badge.top <= area.bottom
      card.style.visibility = onScreen ? 'visible' : 'hidden'
      if (onScreen) {
        const margin = 10
        const width = card.offsetWidth
        const height = card.offsetHeight
        const center = (badge.left + badge.right) / 2 - area.left
        const above = badge.top - area.top - height - margin
        const preferredY = above >= margin ? above : badge.bottom - area.top + margin
        const x = Math.max(margin, Math.min(center - width / 2, area.width - width - margin))
        const y = Math.max(margin, Math.min(preferredY, area.height - height - margin))
        card.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
      }
      frame = requestAnimationFrame(position)
    }
    position()
    return () => cancelAnimationFrame(frame)
  }, [marker])
  return <div ref={cardRef} id={id} className="island-card island-marker-preview" role="tooltip">{children}</div>
}

/** Any failure inside the 3D view hands the student back to the route map. */
class IslandBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onError() }
  render() { return this.state.failed ? null : this.props.children }
}

interface IslandMapProps {
  template: GameVisualTemplate
  /** Scopes the stop the student last saw here, so a newly opened one can be celebrated. */
  gameId?: string
  lessons: Lesson[]
  completedLessons: string[]
  signedIn: boolean
  href: (lessonId: string) => string
  onUnavailable: () => void
}

export function IslandMap({ template, gameId, lessons, completedLessons, signedIn, href, onUnavailable }: IslandMapProps) {
  const router = useRouter()
  const mapRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState<'native' | 'viewport' | null>(null)
  const [preview, setPreview] = useState<StopPreview | null>(null)
  useEffect(() => {
    const sync = () => {
      const active = mapRef.current && document.fullscreenElement === mapRef.current
      setFullscreen(current => active ? 'native' : current === 'native' ? null : current)
      if (!active) setPreview(null)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  useEffect(() => {
    if (fullscreen !== 'viewport') return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setFullscreen(null)
        setPreview(null)
        return
      }
      if (event.key !== 'Tab') return
      const controls = Array.from(mapRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], select, input, [tabindex="0"]') ?? [])
        .filter(control => control.tabIndex >= 0 && control.getClientRects().length > 0)
      const first = controls[0], last = controls[controls.length - 1]
      const active = document.activeElement
      if (!mapRef.current?.contains(active) || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKey)
    }
  }, [fullscreen])

  const exitFullscreen = () => {
    setPreview(null)
    if (fullscreen === 'native' && document.fullscreenElement === mapRef.current) {
      void document.exitFullscreen().catch(() => undefined)
    } else {
      setFullscreen(null)
    }
  }
  const toggleFullscreen = async () => {
    if (fullscreen) {
      exitFullscreen()
      return
    }
    const map = mapRef.current
    if (map?.requestFullscreen) {
      try {
        await map.requestFullscreen()
        return
      } catch { /* Embedded browsers can block native fullscreen. */ }
    }
    setFullscreen('viewport')
  }

  const experience = experienceForTemplate(template)
  const theme = ISLAND_THEMES[template]
  const currentIndex = lessons.findIndex(lesson => !completedLessons.includes(lesson.lesson_id))
  // The furthest stop the student has reached: the lesson they are on, or the last one when all are done
  const reachedTo = currentIndex >= 0 ? currentIndex : lessons.length - 1
  const [selected, setSelected] = useState(reachedTo)
  // Back with a stop newly opened since the last visit: the player starts where the student last
  // saw it and walks to the new stop, which then celebrates. Read once, when the map opens.
  const [arrival] = useState(() => signedIn ? unlockFrom(readSeenStop(gameId), reachedTo) : null)
  const celebrate = arrival === null ? null : reachedTo
  // The player walks to stops the student has reached; further ones are still fogged in.
  const [movement, setMovement] = useState({ to: arrival ?? reachedTo, focus: false })
  const arrivalTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [cheered, setCheered] = useState(false)
  // Nothing starts until the island is on screen: a slow model download must not skip the walk,
  // and the stop is only remembered as seen once the student could actually see it.
  const [sceneReady, setSceneReady] = useState(false)
  useEffect(() => { if (signedIn && sceneReady) rememberSeenStop(gameId, reachedTo) }, [gameId, reachedTo, signedIn, sceneReady])
  const opened = useRef(false)
  useEffect(() => {
    if (!sceneReady) return
    if (!opened.current) {
      opened.current = true
      // A short pause on the old stop, so the walk to the new one is seen
      if (arrival === null) return
      const timer = setTimeout(() => {
        arrivalTimer.current = null
        setMovement({ to: reachedTo, focus: true })
      }, 700)
      arrivalTimer.current = timer
      return () => clearTimeout(timer)
    }
    setSelected(reachedTo)
    setMovement({ to: reachedTo, focus: true })
  }, [reachedTo, arrival, sceneReady])
  useEffect(() => {
    if (!cheered) return
    const timer = setTimeout(() => setCheered(false), 4500)
    return () => clearTimeout(timer)
  }, [cheered])
  const moveTo = (index: number) => {
    if (!sceneReady || index < 0 || index > reachedTo) return
    if (arrivalTimer.current !== null) {
      clearTimeout(arrivalTimer.current)
      arrivalTimer.current = null
    }
    setSelected(index)
    setMovement({ to: index, focus: true })
  }
  const moveWithKey = (key: string) => {
    const next = stopForKey(key, movement.to, reachedTo + 1)
    if (next !== null) moveTo(next)
  }
  const activateStop = (index: number, marker: HTMLButtonElement, touch: boolean) => {
    const lesson = lessons[index]
    if (!lesson) return
    if (fullscreen && touch && (preview?.source !== 'touch' || preview.marker !== marker)) {
      setPreview({ index, marker, source: 'touch' })
      return
    }
    setSelected(index)
    if (canEnterLesson(lessons, index, completedLessons, signedIn)) {
      exitFullscreen()
      router.push(href(lesson.lesson_id))
    }
  }

  const [env, setEnv] = useState({ reduceMotion: false, compact: false })
  useEffect(() => {
    const narrow = window.matchMedia?.('(max-width: 759px)')
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const update = () => setEnv({ compact: narrow?.matches ?? window.innerWidth < 760, reduceMotion: motion?.matches ?? false })
    update()
    narrow?.addEventListener('change', update)
    motion?.addEventListener('change', update)
    return () => {
      narrow?.removeEventListener('change', update)
      motion?.removeEventListener('change', update)
    }
  }, [])

  const stops: IslandSceneStop[] = useMemo(() => lessons.map((lesson, index) => {
    const done = completedLessons.includes(lesson.lesson_id)
    const status = done ? 'done' : index === currentIndex ? 'current' : 'locked'
    const intro = lesson.role === 'intro'
    const final = lesson.role === 'final'
    // The first stop is drawn with a flag (see IslandScene); the last with a star
    const label = intro ? '' : final ? '★' : String(lesson.number)
    const state = done ? '已完成' : status === 'current' ? '目前關卡' : '尚未解鎖'
    return { status, intro, final, label, ariaLabel: `${experience.home.stopLabel(lesson.role, lesson.number)}：${lesson.title}（${state}）` }
  }), [lessons, completedLessons, currentIndex, experience])

  const summaryId = useId()
  const tooltipId = useId()
  const describeStop = (index: number) => {
    const lesson = lessons[index]
    if (!lesson) return null
    const done = completedLessons.includes(lesson.lesson_id)
    const unlocked = canEnterLesson(lessons, index, completedLessons, signedIn)
    const active = index === currentIndex
    const prerequisite = lessons[index - 1]?.title
    return {
      lesson, done, unlocked, active,
      label: experience.home.stopLabel(lesson.role, lesson.number),
      status: done ? '已完成' : active && signedIn ? '目前關卡' : unlocked ? '可開始' : !signedIn ? '登入後開始' : '待解鎖',
      lockReason: !signedIn ? '登入後即可開始' : prerequisite ? `先完成「${prerequisite}」` : '尚未解鎖',
    }
  }
  const selectedStop = describeStop(selected)
  if (!selectedStop) return null
  const { lesson, done, unlocked, active, label, status, lockReason } = selectedStop
  const previewStop = fullscreen && preview ? describeStop(preview.index) : null
  // Every template calls it the same, whatever the scene shows
  const mapName = '3D 地圖'
  const mapTitle = mapName

  return <div ref={mapRef} className={`island-map${fullscreen === 'viewport' ? ' is-viewport-fullscreen' : ''}`}
    role={fullscreen === 'viewport' ? 'dialog' : undefined}
    aria-modal={fullscreen === 'viewport' ? true : undefined}
    aria-label={fullscreen === 'viewport' ? `全螢幕${mapTitle}` : undefined}>
    <div className="island-actions">
      <IslandMusic key={template} template={template} />
      {fullscreen && <button type="button" className="island-control" aria-label="回到目前關卡"
        disabled={!sceneReady} onClick={() => moveTo(reachedTo)}>
        <LocateFixed size={18} aria-hidden="true" />
      </button>}
      <button type="button" className="island-control island-fullscreen" onClick={() => void toggleFullscreen()}
        aria-label={fullscreen ? `退出${mapName}全螢幕` : `全螢幕顯示${mapName}`}>
        {fullscreen ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
        <span>{fullscreen ? '退出全螢幕' : '全螢幕'}</span>
      </button>
      <IslandHint fullscreen={Boolean(fullscreen)} name={mapName} />
    </div>
    <div className="island-stage" role="group" aria-label={mapTitle} aria-describedby={summaryId}
      onPointerDown={event => {
        if (preview?.source === 'touch' && event.target instanceof Node && !preview.marker.contains(event.target)) setPreview(null)
      }}>
      <p id={summaryId} className="island-sr-only">{islandSummary(lessons.length, lessons.filter(l => completedLessons.includes(l.lesson_id)).length, currentIndex >= 0 ? `${experience.home.stopLabel(lessons[currentIndex].role, lessons[currentIndex].number)}：${lessons[currentIndex].title}` : null, mapTitle)}</p>
      <IslandBoundary onError={onUnavailable}>
        <Suspense fallback={<IslandLoading />}>
          <IslandScene template={template} stops={stops} selected={selected} movement={movement}
            reachedTo={reachedTo} onSelect={setSelected} onActivate={activateStop} onMoveKey={moveWithKey}
            markerPreview={fullscreen ? {
              index: previewStop ? preview?.index : undefined,
              tooltipId,
              show: (index, marker, source) => setPreview({ index, marker, source }),
              hide: (marker, source) => setPreview(current => current?.marker === marker && current.source === source ? null : current),
            } : undefined}
            celebrate={celebrate} onCelebrate={() => setCheered(true)} onReady={() => setSceneReady(true)}
            reduceMotion={env.reduceMotion} compact={env.compact} />
        </Suspense>
      </IslandBoundary>
      {preview && previewStop && <IslandPreviewCard id={tooltipId} marker={preview.marker}>
        <div className="island-marker-preview-heading">
          <span className="quest-kicker">{previewStop.label}</span>
          <span className="quest-status">{previewStop.status}</span>
        </div>
        <h3>{previewStop.lesson.title}</h3>
        {previewStop.lesson.description && <p>{previewStop.lesson.description}</p>}
        {!previewStop.unlocked && <span className="quest-lock"><LockKeyhole size={14} aria-hidden="true" />{previewStop.lockReason}</span>}
      </IslandPreviewCard>}
      {/* Always present, so screen readers announce the unlock when it appears */}
      <div className="island-unlock-region" role="status">
        {cheered && celebrate !== null && <p className="island-unlock"><PartyPopper size={18} aria-hidden="true" />新關卡解鎖：{lessons[celebrate]?.title}</p>}
      </div>
      <ol className="island-regions" aria-label={`${mapName}區域`}>
        {theme.regions.map((name, region) => {
          const open = lessons.some((_, index) => regionOf(index) === region)
          return <li key={name} className={open ? 'is-open' : undefined}>{name}<span>{open ? '已開放' : '待更多關卡'}</span></li>
        })}
      </ol>
    </div>
    {!fullscreen && <>
      <div className="island-toolbar">
        {env.compact && <label className="island-stop-list">
          <span>關卡清單</span>
          <select value={selected} onChange={event => setSelected(Number(event.target.value))}>
            {stops.map((stop, i) => <option key={lessons[i].lesson_id} value={i}>{stop.ariaLabel}</option>)}
          </select>
        </label>}
        <button type="button" className="island-control" disabled={!sceneReady} onClick={() => moveTo(reachedTo)}>
          <LocateFixed size={16} aria-hidden="true" />回到目前關卡
        </button>
      </div>
      <section className="island-card" aria-label="選取的關卡">
        <div className="island-card-copy" aria-live="polite">
          <span className="quest-kicker">{label}</span>
          <h3>{lesson.title}</h3>
          <p>{lesson.description || '進入關卡查看學習資料與任務指引。'}</p>
        </div>
        <div className="island-card-footer">
          <span className="quest-status">{status}</span>
          <div className="island-card-actions">
            {sceneReady && selected <= reachedTo && selected !== movement.to && <button type="button" className="island-control"
              onClick={() => moveTo(selected)}>前往此關</button>}
            {unlocked
              ? <Link href={href(lesson.lesson_id)} onNavigate={exitFullscreen} className="quest-stop-link">{done ? '再看一次' : active ? '開始任務' : '進入任務'}<ChevronRight className="quest-direction-icon" size={16} aria-hidden="true" /></Link>
              : <span className="quest-lock"><LockKeyhole size={14} aria-hidden="true" />{lockReason}</span>}
          </div>
        </div>
      </section>
    </>}
  </div>
}

/** True when this browser can draw WebGL; checked once on the client. */
export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}
