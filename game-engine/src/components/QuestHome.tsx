import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Activity, ArrowRight, Check, ChevronDown, ChevronRight, Compass, Flag, LockKeyhole, Orbit, Radio, RotateCcw, Star, Trophy } from 'lucide-react'
import type { GameDefinition, GameVisualTemplate } from '../types/game'
import type { Lesson } from '../types/lesson'
import { canEnterLesson, gameThemeStyle, gameVisualTemplate, missionObjective } from '../lib/mission'
import { GameBrand } from './GameBrand'
import { gameAssetPath } from '../lib/game-asset-path'
import { MentorAvatar } from './MentorAvatar'
import { mentorForTemplate } from '../lib/mentor'
import { experienceForTemplate } from '../lib/template-experience'
import { islandSupports } from '../lib/island/layout'
import { IslandMap, webglAvailable } from './island/IslandMap'

interface QuestHomeProps {
  game?: GameDefinition | null
  gameId?: string
  assignmentId?: string | null
  lessons: Lesson[]
  completedLessons: string[]
  stars: number
  level: number
  exp: number
  signedIn: boolean
  isGuest?: boolean
  // Local-only display name (see saveGuestPlayStats() in lib/supabase.ts -
  // it never accepts a name, so nothing here ever reaches Supabase).
  guestName?: string | null
  completionTime: string | null
  rank: number | null
  onStart: () => void
  onReset: () => void
  onLeaderboard: () => void
}

function HeroArtwork({ template }: { template: GameVisualTemplate }) {
  const artwork: Record<GameVisualTemplate, { src: string; caption: string }> = {
    discovery: { src: '/template-art/discovery-hero.webp', caption: '每一步，都是新的發現' },
    'neo-brutal': { src: '/template-art/neo-blocks-hero.webp', caption: '把挑戰拆成一塊一塊' },
    arcade: { src: '/template-art/arcade-hero.webp', caption: 'READY · LEARN · LEVEL UP' },
    'forest-camp': { src: '/template-art/forest-camp-hero.webp', caption: '慢慢探索，也能走得很遠' },
    'arcane-archive': { src: '/template-art/arcane-archive-hero.webp', caption: '翻開知識，解鎖新的篇章' },
    'orbital-lab': { src: '/template-art/orbital-lab-hero.webp', caption: '啟動研究，連結每個新發現' },
    'city-district': { src: '/template-art/city-district-hero.webp', caption: '沿著街區，把問題解開' },
    'story-gallery': { src: '/template-art/story-gallery-hero.webp', caption: '循著展品，拼出自己的觀點' },
  }
  const selectedArtwork = artwork[template]
  return <div className="quest-hero-art" aria-hidden="true">
    {/* Local transparent artwork uses the Game Engine base path. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={gameAssetPath(selectedArtwork.src)} alt="" width="720" height="526" />
    <span className="quest-art-caption">{selectedArtwork.caption}</span>
  </div>
}

export function QuestHome(props: QuestHomeProps) {
  const { game, gameId, assignmentId, lessons, completedLessons, signedIn } = props
  const completed = lessons.filter(lesson => completedLessons.includes(lesson.lesson_id))
  const current = lessons.find(lesson => !completedLessons.includes(lesson.lesson_id))
  const currentIndex = current ? lessons.findIndex(lesson => lesson.lesson_id === current.lesson_id) : lessons.length - 1
  const allDone = lessons.length > 0 && completed.length === lessons.length
  const progressPercent = lessons.length ? Math.round(completed.length / lessons.length * 100) : 0
  const pendingModules = Math.max(lessons.length - completed.length, 0)
  const remainingMinutes = lessons
    .filter(lesson => !completedLessons.includes(lesson.lesson_id))
    .reduce((total, lesson) => total + (Number.parseInt(lesson.duration || '', 10) || 0), 0)
  // No leading /games here - basePath already adds it to every next/link href.
  const assignmentQuery = assignmentId ? `?assignment=${encodeURIComponent(assignmentId)}` : ''
  const href = (id: string) => gameId ? `/${gameId}/lessons/${id}${assignmentQuery}` : `/lessons/${id}`
  const homeHref = gameId ? `/${gameId}${assignmentQuery}` : '/'
  const template = gameVisualTemplate(game?.settings.theme)
  const mentor = mentorForTemplate(template)
  const experience = experienceForTemplate(template)
  // Follow a saved view preference before applying the template's default.
  const viewKey = `quest-map-view:${gameId || 'legacy'}`
  const defaultView = template === 'city-district' || template === 'story-gallery' ? 'island' : 'route'
  const [view, setView] = useState<'route' | 'island'>('route')
  const [islandReady, setIslandReady] = useState(false)
  useEffect(() => {
    if (!islandSupports(lessons.length) || !webglAvailable()) { setIslandReady(false); return }
    setIslandReady(true)
    let savedView: string | null = null
    try { savedView = window.localStorage.getItem(viewKey) } catch { /* preference only */ }
    setView(savedView === 'route' || savedView === 'island' ? savedView : defaultView)
  }, [viewKey, lessons.length, defaultView])
  const chooseView = (next: 'route' | 'island') => {
    setView(next)
    try { window.localStorage.setItem(viewKey, next) } catch { /* preference only */ }
  }
  const showIsland = islandReady && view === 'island'
  return <div className="quest-shell" data-quest-template={template} data-experience-layout={experience.home.layout} style={gameThemeStyle(game?.settings.theme)}>
    <a className="quest-skip" href="#mission-map">跳至任務地圖</a>
    <header className="quest-header"><div className="quest-header-inner">
      <Link href={homeHref} aria-label="遊戲首頁"><GameBrand game={game} legacy={!gameId} /></Link>
      <div className="quest-player-stats"><span>Lv. {props.level}</span><span title="經驗值">{props.exp} XP</span><span><Star size={16} aria-hidden="true" />{props.stars}</span></div>
    </div></header>
    {signedIn && props.isGuest && (
      <p className="quest-guest-notice" role="status">
        {props.guestName && props.guestName !== '訪客玩家' ? `嗨，${props.guestName}！` : ''}
        訪客模式・進度僅保存在這台裝置，清除瀏覽器資料會遺失紀錄。匿名的遊玩統計和 AI 助教對話會提供給老師參考，不含姓名
      </p>
    )}

    <main className="quest-container">
      <section className="quest-hero" aria-labelledby="quest-title">
        <div className="quest-hero-copy">
          <span className="quest-eyebrow"><span className="quest-dot" /> {experience.home.eyebrow}</span>
          <h1 id="quest-title">{game?.title || 'Excel 大師挑戰'}</h1>
          <p>{game?.description || '從一個問題開始，探索資料、練習解題，完成屬於你的學習旅程。'}</p>
          <div className="quest-hero-actions"><button className="quest-button quest-button-light" onClick={props.onStart}>{allDone ? '回顧學習任務' : signedIn ? '繼續我的任務' : '開始學習'}<ArrowRight className="quest-direction-icon" size={18} aria-hidden="true" /></button><a href="#mission-map" className="quest-hero-link"><span>{experience.home.journeyLink}</span><ChevronDown className="quest-direction-icon is-down" size={16} aria-hidden="true" /></a></div>
          {template === 'orbital-lab' && <div className="quest-flight-telemetry" aria-label="航程遙測摘要">
            <div><Activity aria-hidden="true" /><span>航程同步<strong>{progressPercent}%</strong></span></div>
            <div><Orbit aria-hidden="true" /><span>待執行模組<strong>{pendingModules}</strong></span></div>
            <div><Radio aria-hidden="true" /><span>艙室連線<strong>{allDone ? '航程完成' : 'ONLINE'}</strong></span></div>
          </div>}
        </div>
        <HeroArtwork template={template} />
      </section>

      <div className="quest-overview"><div><Flag size={18} /><strong>已完成 {completed.length} / {lessons.length}</strong><span>{experience.home.journeyUnit}</span></div><div className="quest-progress" role="progressbar" aria-label={`${experience.home.journeyTitle}完成進度`} aria-valuemin={0} aria-valuemax={lessons.length || 1} aria-valuenow={completed.length}><span style={{width: `${lessons.length ? completed.length / lessons.length * 100 : 0}%`}} /></div><span className="quest-overview-note">{allDone ? experience.home.completeTitle : remainingMinutes ? `剩餘約 ${remainingMinutes} 分鐘` : '依自己的步調前進'}</span></div>

      <div className="quest-home-grid">
        <section id="mission-map" className="quest-map" aria-labelledby="map-title">
          <div className="quest-section-heading"><div><span className="quest-kicker">{experience.home.journeyKicker}</span><h2 id="map-title">{experience.home.journeyTitle}</h2></div><span className="quest-small-label">{template === 'orbital-lab' && <i className="quest-live-signal" aria-hidden="true" />}{!lessons.length ? '尚未設定內容' : allDone ? experience.home.completeTitle : `目前第 ${Math.max(currentIndex + 1, 1)} / ${lessons.length} ${experience.home.journeyUnit}`}</span>
            {islandReady && <div className="quest-view-toggle" role="group" aria-label="地圖顯示方式">
              <button type="button" aria-pressed={!showIsland} onClick={() => chooseView('route')}>路線圖</button>
              <button type="button" aria-pressed={showIsland} onClick={() => chooseView('island')}>{defaultView === 'island' ? '3D 地圖' : '3D 島嶼'}</button>
            </div>}</div>
          {!signedIn && <p className="quest-map-note">先點選「開始學習」登入，再依序進入關卡。</p>}
          {showIsland ? <IslandMap template={template} gameId={gameId} lessons={lessons} completedLessons={completedLessons} signedIn={signedIn} href={href} onUnavailable={() => { setIslandReady(false); setView('route') }} /> : <ol className="quest-path">
            {lessons.map((lesson, index) => {
              const done = completedLessons.includes(lesson.lesson_id)
              const unlocked = canEnterLesson(lessons, index, completedLessons, signedIn)
              const active = current?.lesson_id === lesson.lesson_id
              const prerequisite = index > 0 ? lessons[index - 1]?.title : undefined
              return <li key={lesson.lesson_id} className={`quest-stop ${lesson.role === 'final' ? 'is-final' : ''} ${done ? 'is-done' : active ? 'is-current' : 'is-pending'}`} aria-current={active && signedIn ? 'step' : undefined}>
                <span className="quest-node" aria-hidden="true"><span>{done ? <Check size={23} /> : lesson.number}</span></span>
                <div className="quest-stop-card">
                  {template === 'orbital-lab' && <span className="quest-module-channel" aria-hidden="true">CH {String(index + 1).padStart(2, '0')}</span>}
                  <div className="quest-stop-top"><span className="quest-kicker">{experience.home.stopLabel(lesson.role, lesson.number)}</span><span className="quest-status">{done ? '已完成' : active && signedIn ? '你在這裡' : unlocked ? '可開始' : !signedIn ? '登入後開始' : '待解鎖'}</span></div>
                  <h3>{lesson.title}</h3><p className="quest-stop-summary">{lesson.description || '進入關卡查看學習資料與任務指引。'}</p>
                  <div className="quest-stop-footer">{lesson.duration ? <span>約 {lesson.duration} 分鐘</span> : <span>依自己的步調探索</span>}
                    {unlocked ? <Link href={href(lesson.lesson_id)} className="quest-stop-link">{done ? '再看一次' : active ? '開始任務' : '進入任務'}<ChevronRight className="quest-direction-icon" size={16} aria-hidden="true" /></Link> : <span className="quest-lock"><LockKeyhole size={14} />{!signedIn ? '登入後即可開始' : prerequisite ? `先完成「${prerequisite}」` : '尚未解鎖'}</span>}
                  </div>
                </div>
              </li>
            })}
          </ol>}
          {allDone && <div className="quest-map-finish"><Flag /><div><strong>{experience.home.completeTitle}</strong><p>{experience.home.completeMessage}</p></div></div>}
        </section>

        <aside className="quest-sidebar">
          <section className="quest-panel quest-current"><span className="quest-kicker">{allDone ? 'COMPLETE' : experience.home.currentKicker}</span><h2>{allDone ? experience.home.completeTitle : experience.home.currentTitle}</h2><h3>{current?.title || '所有內容已完成'}</h3><p>{current ? missionObjective(current) : experience.home.completeMessage}</p><button className="quest-button" onClick={props.onStart}>{allDone ? '回顧任務' : signedIn ? '繼續任務' : '開始學習'}<ArrowRight className="quest-direction-icon" size={16} aria-hidden="true" /></button></section>
          <section className="quest-panel quest-mentor"><div className="quest-mentor-heading"><MentorAvatar template={template} className="quest-mentor-avatar" /><div><span className="quest-kicker">LEARNING COMPANION</span><h2>{mentor.name} · {mentor.role}</h2><span className="quest-mentor-tagline">{mentor.tagline}</span></div></div><p>{current?.mission?.mentorMessage || mentor.homeMessage}</p><span className="quest-mentor-note">先思考，再提問；解法不只靠記憶。</span></section>
          <section className="quest-panel quest-record"><div className="quest-panel-title"><Compass size={19} /><h2>{experience.home.recordTitle}</h2></div>{completed.length ? <ul className="quest-completed-list">{completed.map(lesson => <li key={lesson.lesson_id}><Check size={15} /><span>{lesson.title}</span></li>)}</ul> : <p>{experience.home.emptyRecord}</p>}<div className="quest-record-footer"><span><Star size={15} /> {props.stars} 顆星星</span><span>Lv. {props.level}</span></div></section>
          <button className="quest-secondary-action" onClick={props.onLeaderboard}><Trophy size={17} aria-hidden="true" /><span>查看完成時間排行榜</span><ChevronRight className="quest-direction-icon" size={16} aria-hidden="true" /></button>
          {allDone && <><p className="quest-caption">完成時間 {props.completionTime || '--:--'} · 排名 {props.rank || '—'}<br />時間紀錄僅供參考，不代表學習能力。</p><button className="quest-secondary-action" onClick={() => { if (window.confirm('重新挑戰會清除此裝置中這款遊戲的學習進度與登入資料，確定繼續嗎？')) props.onReset() }}><RotateCcw size={16} />重設本機進度</button></>}
        </aside>
      </div>
      <footer className="quest-footer">{experience.home.footerCode}<span>{experience.home.footerMessage}</span></footer>
    </main>
  </div>
}
