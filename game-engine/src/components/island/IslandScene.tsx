'use client'

import { useEffect, useMemo, useRef, useState, type ComponentRef, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, MeshReflectorMaterial, OrbitControls, Sparkles, Stars, useGLTF } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Flag } from 'lucide-react'
import type { GameVisualTemplate } from '../../types/game'
import { LAYOUT_FOR_TEMPLATE, regionsInUse, type IslandLayout, type IslandSpot } from '../../lib/island/layout'
import { ISLAND_MODELS, ISLAND_THEMES } from '../../lib/island/themes'
import { animateIsland, buildLand, buildRoute, markShared, type IslandModels, type IslandRouteStop } from '../../lib/island/builder'
import { animateCharacter, buildPlayer } from '../../lib/island/character'
import { FACE_CAMERA, WALK_SPEED, planWalk, redirectWalk, sampleWalk, standPoint, type Walk } from '../../lib/island/walker'
import { MAX_DISTANCE, frameOpenIsland, islandViewDirection } from '../../lib/island/framing'
import { gameAssetPath } from '../../lib/game-asset-path'
import { directionForKey, stopForKey } from '../../lib/island/keyboard'
import { CELEBRATION_SECONDS, cheerAt, confettiAt, confettiPieces } from '../../lib/island/celebration'

export interface IslandSceneStop extends IslandRouteStop { label: string; ariaLabel: string }

export type IslandMarkerPreviewSource = 'pointer' | 'focus'

interface IslandMarkerPreview {
  index?: number
  tooltipId: string
  show: (index: number, marker: HTMLButtonElement, source: IslandMarkerPreviewSource) => void
  hide: (marker: HTMLButtonElement, source: IslandMarkerPreviewSource) => void
}

interface IslandSceneProps {
  template: GameVisualTemplate
  stops: IslandSceneStop[]
  selected: number
  /** Stop the player walks to; it starts at the student's current lesson. */
  movement: { to: number; focus: boolean }
  reachedTo: number
  onSelect: (index: number) => void
  onActivate: (index: number, marker: HTMLButtonElement, touch: boolean) => void
  markerPreview?: IslandMarkerPreview
  onMoveKey: (key: string) => void
  /** A newly opened stop: when the player reaches it, confetti bursts and the player cheers. */
  celebrate: number | null
  /** Called once, when the player arrives at `celebrate`. */
  onCelebrate: () => void
  /** Called once the models have loaded and the island is on screen. */
  onReady: () => void
  reduceMotion: boolean
  /** Small screens display fewer badges and skip bloom and reflections. */
  compact: boolean
}

/** The player is about this tall; the badge of the stop it stands at moves up to stay clear. */
const PLAYER_HEIGHT = 2
const CAMERA_FOV = 42
const MODEL_URLS = ISLAND_MODELS.map(name => gameAssetPath(`/island/kenney/${name}.glb`))
const NO_MODEL_URLS: string[] = []
const hex = (value: number) => `#${value.toString(16).padStart(6, '0')}`

function useIslandModels(procedural: boolean): IslandModels {
  // No Draco or meshopt: the Kenney models are plain glTF. The meshopt decoder is WebAssembly,
  // which the game's content security policy (no 'unsafe-eval') would refuse to start.
  const gltfs = useGLTF(procedural ? NO_MODEL_URLS : MODEL_URLS, false, false)
  return useMemo(() => Object.fromEntries(gltfs.map((model, i) => [ISLAND_MODELS[i], markShared(model.scene)])) as IslandModels, [gltfs])
}

function Sea({ template, reduceMotion }: { template: GameVisualTemplate; reduceMotion: boolean }) {
  const theme = ISLAND_THEMES[template]
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(160, 160, 48, 48)
    geo.rotateX(-Math.PI / 2)
    return geo
  }, [])
  const base = useMemo(() => Float32Array.from(geometry.attributes.position.array), [geometry])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => {
    if (reduceMotion || theme.sea !== 'water' || template === 'neo-brutal') return
    const t = clock.elapsedTime, p = geometry.attributes.position.array as Float32Array
    for (let k = 0; k < p.length; k += 3) p[k + 1] = base[k + 1] + Math.sin(p[k] * 0.35 + t * 0.9) * 0.12 + Math.cos(p[k + 2] * 0.3 + t * 0.7) * 0.1
    geometry.attributes.position.needsUpdate = true
    geometry.computeVertexNormals()
  })
  if (theme.sea === 'void') return null
  return <>
    <mesh geometry={geometry} position={[0, -0.35, 0]} receiveShadow>
      <meshStandardMaterial color={theme.seaColor} flatShading roughness={0.6} metalness={0.05} />
    </mesh>
    {theme.sea === 'grid' && <gridHelper args={[120, 60, 0x526797, 0x3c537d]} position={[0, -0.3, 0]} material-transparent material-opacity={0.23} />}
  </>
}

/** Confetti in the template's colours, thrown up from a stop. */
function Confetti({ at, colors, startedAt }: { at: IslandSpot; colors: number[]; startedAt: RefObject<number> }) {
  const pieces = useMemo(() => confettiPieces(undefined, colors.length), [colors.length])
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => new THREE.PlaneGeometry(0.16, 0.24), [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), [])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useEffect(() => {
    const m = mesh.current
    if (!m) return
    const color = new THREE.Color()
    pieces.forEach((piece, i) => m.setColorAt(i, color.set(colors[piece.tone])))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [pieces, colors])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const m = mesh.current
    if (!m) return
    const t = (performance.now() - startedAt.current) / 1000
    m.visible = t >= 0 && t < CELEBRATION_SECONDS
    if (!m.visible) return
    pieces.forEach((piece, i) => {
      const state = confettiAt(piece, t)
      dummy.position.set(at.x + state.position.x, at.y + state.position.y, at.z + state.position.z)
      dummy.rotation.set(state.rotation.x, state.rotation.y, 0)
      dummy.scale.setScalar(Math.max(0.0001, state.scale))
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[geometry, material, pieces.length]} visible={false} frustumCulled={false} />
}

function World({ template, stops, selected, movement, reachedTo, onSelect, onActivate, markerPreview, celebrate, onCelebrate, onReady, reduceMotion, compact }: IslandSceneProps) {
  const walkTo = movement.to
  const theme = ISLAND_THEMES[template]
  const layout = LAYOUT_FOR_TEMPLATE[template]
  const procedural = layout === 'streets' || layout === 'exhibits'
  const models = useIslandModels(procedural)
  const land = useMemo(() => buildLand(theme, layout, models), [theme, layout, models])
  useEffect(() => () => land.dispose(), [land])
  // Rebuilt only when a lesson's state changes, not on every render
  const stopsKey = stops.map(stop => `${stop.status}${stop.intro ? 'i' : ''}${stop.final ? 'f' : ''}`).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const route = useMemo(() => buildRoute(theme, land.spots, stops, models), [theme, land, models, stopsKey])
  useEffect(() => () => route.dispose(), [route])

  useEffect(() => {
    const used = regionsInUse(stops.length)
    land.regions.forEach((group, r) => { group.visible = used[r] })
    land.stages.forEach(stage => { stage.visible = stage.userData.spotIndex < stops.length })
  }, [land, stops.length])

  // The player walks the route
  const player = useMemo(() => {
    const figure = buildPlayer(template)
    // A ring in the template's accent marks the player wherever it walks
    const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 32), new THREE.MeshBasicMaterial({ color: theme.ring, transparent: true, opacity: 0.85, side: THREE.DoubleSide, toneMapped: false }))
    marker.rotation.x = -Math.PI / 2
    marker.position.y = 0.03
    figure.root.add(marker)
    return figure
  }, [template, theme.ring])
  useEffect(() => () => player.dispose(), [player])
  const walk = usePlayerWalk(layout, land.spots, Math.min(walkTo, stops.length - 1), reduceMotion)
  // The celebration starts when the player arrives at the newly opened stop
  const celebratedAt = useRef(-Infinity)
  const celebrated = useRef(false)
  const announce = useRef(onCelebrate)
  // World renders only once the models have loaded (useIslandModels suspends until then)
  const ready = useRef(onReady)
  useEffect(() => {
    announce.current = onCelebrate
    ready.current = onReady
  }, [onCelebrate, onReady])
  useEffect(() => { ready.current() }, [])
  const confettiColors = useMemo(() => [theme.ring, 0xffffff, 0xf2b13c], [theme.ring])
  const [arrived, setArrived] = useState(false)

  // Keyboard: the selected badge is the group's one tab stop; arrows move along the route
  const badges = useRef<(HTMLButtonElement | null)[]>([])
  const badgePointerType = useRef('')
  const keyed = useRef(false)
  useEffect(() => {
    if (!keyed.current) return
    keyed.current = false
    badges.current[selected]?.focus({ preventScroll: true })
  }, [selected])
  const onBadgeKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (directionForKey(event.key) === null && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const next = stopForKey(event.key, index, stops.length)
    if (next === null) return
    keyed.current = true
    onSelect(next)
  }

  const controls = useThree(state => state.controls) as ComponentRef<typeof OrbitControls> | null
  const camera = useThree(state => state.camera)
  const scene = useThree(state => state.scene)
  const aspect = useThree(state => state.size.width / Math.max(1, state.size.height))
  const direction = islandViewDirection(layout)
  // Raise a badge just enough to clear the avatar when it stands there.
  const raisedLabels = useMemo(() => route.labels.map((label, i) => {
    const summit = layout === 'lake' && stops[i].final && stops[i].status === 'done'
    const clearance = summit ? 1.3 : 0.55
    const y = layout === 'station'
      ? label.y + PLAYER_HEIGHT * 0.75
      : Math.max(label.y, land.spots[i].y + PLAYER_HEIGHT + clearance)
    return new THREE.Vector3(label.x, y, label.z)
  }), [route, land, layout, stops])
  // On a phone, a neighbour can project directly over the player's tap target.
  // Keep the player anchored and nudge only nearby labels in screen space.
  const spaceBadge = useMemo(() => {
    const point = new THREE.Vector3(), target = new THREE.Vector3()
    return (object: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }) => {
      point.setFromMatrixPosition(object.matrixWorld).project(camera)
      target.copy(raisedLabels[walkTo]).project(camera)
      const x = (1 + point.x) * size.width / 2, y = (1 - point.y) * size.height / 2
      const dx = (point.x - target.x) * size.width / 2, dy = (target.y - point.y) * size.height / 2
      const distance = Math.hypot(dx, dy)
      const gap = 44 - distance
      if (gap <= 0) return [x, y]
      if (distance < 1) return [x, y - 44]
      return [x + dx * gap / distance, y + dy * gap / distance]
    }
  }, [raisedLabels, walkTo])
  const badgeHeights = useMemo(() => raisedLabels.map((label, i) => label.y - land.spots[i].y), [raisedLabels, land])
  const framing = useMemo(() => {
    const visible = regionsInUse(stops.length)
    const anchors = aspect >= 1 || stops.length <= 5 ? land.cameraAnchors.filter((_, region) => visible[region]).flat() : []
    return frameOpenIsland(land.spots, stops.length, aspect, CAMERA_FOV, badgeHeights, anchors, direction)
  }, [land, stops.length, aspect, badgeHeights, direction])
  useEffect(() => {
    const { center, distance } = framing
    camera.position.set(center.x + direction.x * distance, center.y + direction.y * distance, center.z + direction.z * distance)
    if (controls) {
      // A narrow view may need the camera further back than the usual zoom-out limit
      controls.maxDistance = Math.max(MAX_DISTANCE, distance + 4)
      controls.target.set(center.x, center.y, center.z); controls.update()
    }
    // Haze begins past the island, however far back the camera is
    if (scene.fog instanceof THREE.Fog) { scene.fog.near = distance + 10; scene.fog.far = distance + 75 }
  }, [framing, direction, camera, controls, scene])
  const following = useRef(false)
  useEffect(() => { following.current = movement.focus }, [movement])
  useEffect(() => {
    if (!controls) return
    const stopFollowing = () => { following.current = false }
    controls.addEventListener('start', stopFollowing)
    return () => controls.removeEventListener('start', stopFollowing)
  }, [controls])
  const focus = useMemo(() => new THREE.Vector3(), [])
  const ring = useRef<THREE.Mesh>(null)
  useFrame(({ clock }, delta) => {
    const frame = walk.advance(delta)
    if (celebrate !== null && !celebrated.current && !frame.moving && frame.target === celebrate) {
      celebrated.current = true
      celebratedAt.current = performance.now()
      announce.current()
      setArrived(true)
    }
    player.root.position.set(frame.position.x, frame.position.y, frame.position.z)
    player.root.rotation.y = procedural && !frame.moving
      ? Math.atan2(camera.position.x - frame.position.x, camera.position.z - frame.position.z)
      : frame.heading
    // Reduced motion: the walk is instant and the player holds still
    const time = reduceMotion ? 0 : clock.elapsedTime
    const cheer = reduceMotion ? 0 : cheerAt((performance.now() - celebratedAt.current) / 1000)
    animateCharacter(player, time, { moving: frame.moving, hopping: frame.hopping, shake: 0, cheer })
    if (controls && following.current) {
      const point = frame.moving ? frame.position : land.spots[frame.target]
      focus.set(point.x, point.y + 0.4, point.z)
      controls.target.lerp(focus, reduceMotion ? 1 : 1 - Math.exp(-4 * delta))
      if (!frame.moving && controls.target.distanceToSquared(focus) < 0.001) {
        controls.target.copy(focus)
        following.current = false
      }
      controls.update()
    }
    if (reduceMotion) return
    const t = clock.elapsedTime
    animateIsland(land.root, t)
    animateIsland(route.root, t)
    if (land.boat) { land.boat.position.y = -0.25 + Math.sin(t * 1.3) * 0.06; land.boat.rotation.z = Math.sin(t * 1.1) * 0.05 }
    if (layout === 'floaters') land.regions.forEach((group, r) => { group.position.y = Math.sin(t * 0.6 + r) * 0.08 })
    if (ring.current) {
      const material = ring.current.material as THREE.MeshBasicMaterial
      material.opacity = 0.55 + Math.sin(t * 3) * 0.3
      ring.current.scale.setScalar(1 + Math.sin(t * 3) * 0.05)
    }
  })

  const current = stops.findIndex(stop => stop.status === 'current')
  const currentSpot = current < 0 ? null : land.spots[current]
  const currentMarker = currentSpot && procedural ? standPoint(currentSpot, layout) : currentSpot

  return <>
    <color attach="background" args={[theme.sky]} />
    <fog attach="fog" args={[theme.sky, 40, 90]} />
    <hemisphereLight args={[theme.hemi[0], theme.hemi[1], theme.hemi[2]]} />
    <directionalLight castShadow position={[12, 22, 10]} color={theme.sunColor ?? 0xffffff} intensity={theme.sun}
      shadow-mapSize={[1024, 1024]} shadow-normalBias={0.032} shadow-bias={-0.00015}
      shadow-camera-left={-18} shadow-camera-right={18} shadow-camera-top={18} shadow-camera-bottom={-18} />
    {theme.fill && <directionalLight position={[-12, 8, -9]} color={theme.fill[0]} intensity={theme.fill[1]} />}
    <Sea template={template} reduceMotion={reduceMotion} />
    {theme.skyTop !== undefined && <SkyDome top={theme.skyTop} horizon={theme.sky} floor={theme.skyFloor} />}
    {theme.stars && <Stars radius={70} depth={30} count={1500} factor={3} saturation={0} fade speed={reduceMotion ? 0 : 0.5} />}
    {template === 'orbital-lab' && <group position={[-12, -8, -48]} rotation={[0.16, 0.37, -0.18]}>
      <mesh>
        <sphereGeometry args={[6.2, 16, 10]} />
        <meshStandardMaterial color="#586a94" roughness={0.92} flatShading />
      </mesh>
      <mesh rotation-x={-Math.PI / 2}>
        <ringGeometry args={[7.35, 10.5, 48]} />
        <meshBasicMaterial color="#8293bc" side={THREE.DoubleSide} transparent opacity={0.35} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2}>
        <ringGeometry args={[10.62, 10.92, 48]} />
        <meshBasicMaterial color="#8293bc" side={THREE.DoubleSide} transparent opacity={0.18} depthWrite={false} />
      </mesh>
    </group>}
    {template === 'arcane-archive' && <Sparkles count={38} scale={[30, 8, 30]} position={[0, 3, -1]} size={2} speed={reduceMotion ? 0 : 0.3} color="#f0d28c" />}
    <primitive object={land.root} />
    {land.lake && <mesh rotation-x={-Math.PI / 2} position-y={land.lake.y}>
      <shapeGeometry args={[land.lake.shape]} />
      {!compact
        ? <MeshReflectorMaterial color={hex(theme.lake ?? 0x74c6cc)} blur={[200, 80]} resolution={512} mixBlur={1} mixStrength={0.58} roughness={0.43} depthScale={0.4} minDepthThreshold={0.4} maxDepthThreshold={1.2} metalness={0.05} mirror={0.3} />
        : <meshStandardMaterial color={hex(theme.lake ?? 0x74c6cc)} roughness={0.3} />}
    </mesh>}
    <primitive object={route.root} />
    {currentMarker && <>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[currentMarker.x, currentMarker.y + 0.06, currentMarker.z]}>
        <ringGeometry args={[0.85, 1.05, 32]} />
        <meshBasicMaterial color={theme.ring} transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <Sparkles count={18} scale={[2, 2, 2]} position={[currentMarker.x, currentMarker.y + 1, currentMarker.z]} size={4} speed={reduceMotion ? 0 : 0.6} color={hex(theme.ring)} />
    </>}
    <primitive object={player.root} />
    {celebrate !== null && !reduceMotion && land.spots[celebrate] && <Confetti at={land.spots[celebrate]} colors={confettiColors} startedAt={celebratedAt} />}
    {route.labels.map((position, i) => {
      const stop = stops[i]
      if (compact && !markerPreview && Math.abs(i - reachedTo) > 1 && i !== selected && i !== walkTo) return null
      return <Html key={i} position={i === walkTo ? raisedLabels[i] : position} center zIndexRange={[30, 0]}
        calculatePosition={compact && i !== walkTo ? spaceBadge : undefined}>
        <button type="button" ref={el => { badges.current[i] = el }} tabIndex={i === selected ? 0 : -1}
          className={`island-badge is-${stop.status}${stop.final ? ' is-final' : ''}${i === selected ? ' is-selected' : ''}${arrived && i === celebrate ? ' is-unlocked' : ''}`}
          aria-label={stop.ariaLabel} aria-pressed={i === selected}
          aria-describedby={markerPreview?.index === i ? markerPreview.tooltipId : undefined}
          onPointerEnter={event => {
            if (event.pointerType !== 'touch' && event.buttons === 0) markerPreview?.show(i, event.currentTarget, 'pointer')
          }}
          onPointerLeave={event => markerPreview?.hide(event.currentTarget, 'pointer')}
          onFocus={event => {
            if (event.currentTarget.matches(':focus-visible')) markerPreview?.show(i, event.currentTarget, 'focus')
          }}
          onBlur={event => markerPreview?.hide(event.currentTarget, 'focus')}
          onPointerDown={event => { badgePointerType.current = event.pointerType }}
          onClick={event => onActivate(i, event.currentTarget, event.detail > 0 && badgePointerType.current === 'touch')}
          onKeyDown={event => onBadgeKey(event, i)}>{stop.intro ? <Flag size={14} strokeWidth={2.5} aria-hidden="true" /> : stop.label}</button>
      </Html>
    })}
    {!compact && theme.glow && <EffectComposer>
      <Bloom mipmapBlur luminanceThreshold={0.82} intensity={0.64} />
    </EffectComposer>}
  </>
}

/** Keeps the player's walk along the route, re-planning from where it is whenever the target changes. */
function usePlayerWalk(layout: IslandLayout, spots: IslandSpot[], target: number, reduceMotion: boolean) {
  const state = useRef<{ walk: Walk; travelled: number } | null>(null)
  const ensureState = () => {
    if (!state.current) {
      state.current = { walk: planWalk(layout, spots, standPoint(spots[target], layout), target, target, target), travelled: 0 }
    }
    return state.current
  }
  useEffect(() => {
    const s = ensureState()
    if (s.walk.target === target) return
    s.walk = redirectWalk(layout, spots, s.walk, s.travelled, target)
    s.travelled = 0
  }, [layout, spots, target])
  return {
    advance(delta: number) {
      const s = ensureState()
      s.travelled = reduceMotion ? s.walk.total : s.travelled + Math.min(delta, 0.1) * WALK_SPEED
      const frame = sampleWalk(s.walk, s.travelled)
      return { position: frame.position, heading: frame.done ? FACE_CAMERA : frame.heading, moving: !frame.done, hopping: frame.hopping, target: s.walk.target }
    },
  }
}

/** A large sphere seen from inside, coloured from `top` overhead down to `bottom` at the horizon. */
function SkyDome({ top, horizon, floor }: { top: number; horizon: number; floor?: number }) {
  const geometry = useMemo(() => {
    const geo = new THREE.SphereGeometry(SKY_RADIUS, 32, 16)
    const low = new THREE.Color(horizon), high = new THREE.Color(top), nadir = new THREE.Color(floor ?? horizon)
    const c = new THREE.Color(), colors: number[] = []
    const pos = geo.attributes.position
    for (let k = 0; k < pos.count; k++) {
      const altitude = pos.getY(k) / SKY_RADIUS
      c.copy(low).lerp(high, THREE.MathUtils.smoothstep(altitude, -0.05, 0.6))
      c.lerp(nadir, THREE.MathUtils.smoothstep(-altitude, 0.04, 0.72))
      colors.push(c.r, c.g, c.b)
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return geo
  }, [top, horizon, floor])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry}><meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} /></mesh>
}
const SKY_RADIUS = 150

const TAP_SLOP = 6
const badgeAt = (target: EventTarget | null) => target instanceof Element ? target.closest('.island-badge') : null

/** OrbitControls can rotate on the same pointer sequence that a browser later calls a click. */
function useMapGestures() {
  const gesture = useRef({
    pointers: new Map<number, { x: number; y: number }>(),
    cancelled: true,
    badge: null as Element | null,
  })
  useEffect(() => {
    const state = gesture.current
    const move = (event: PointerEvent) => {
      const origin = state.pointers.get(event.pointerId)
      if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > TAP_SLOP) state.cancelled = true
    }
    const end = (event: PointerEvent) => {
      move(event)
      if (state.pointers.delete(event.pointerId) && event.type === 'pointercancel') state.cancelled = true
    }
    const reset = () => {
      state.pointers.clear()
      state.cancelled = true
    }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', end, true)
    window.addEventListener('pointercancel', end, true)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', end, true)
      window.removeEventListener('pointercancel', end, true)
      window.removeEventListener('blur', reset)
    }
  }, [])
  return {
    onPointerDownCapture(event: ReactPointerEvent<HTMLDivElement>) {
      const state = gesture.current
      if (state.pointers.size === 0) {
        state.cancelled = event.button !== 0
        state.badge = badgeAt(event.target)
      } else {
        state.cancelled = true
      }
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    },
    onWheelCapture() { gesture.current.cancelled = true },
    onClickCapture(event: MouseEvent<HTMLDivElement>) {
      // Keyboard activation has no pointer gesture to validate.
      if (event.detail === 0) return
      const state = gesture.current
      const badge = badgeAt(event.target)
      if (state.cancelled || state.pointers.size > 0 || state.badge !== badge) {
        event.preventDefault()
        event.stopPropagation()
      } else if (!badge) {
        event.currentTarget.focus({ preventScroll: true })
      }
    },
  }
}

export default function IslandScene(props: IslandSceneProps) {
  const gestures = useMapGestures()
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || directionForKey(event.key) === null) return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    if (!event.repeat) props.onMoveKey(event.key)
  }
  return <Canvas {...gestures} onKeyDown={onKeyDown} tabIndex={0} role="group"
    aria-label="3D 地圖角色控制" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown" className="island-viewport"
    shadows flat dpr={[1, 1.75]} camera={{ position: [11, 13.5, 17.5], fov: CAMERA_FOV, near: 0.1, far: 220 }}>
    <OrbitControls makeDefault enableDamping minDistance={7} maxDistance={MAX_DISTANCE} maxPolarAngle={Math.PI * 0.44} />
    <World {...props} />
  </Canvas>
}
