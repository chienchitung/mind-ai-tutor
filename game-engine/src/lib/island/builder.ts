import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { IslandLayout, IslandSpot } from './layout'
import { CAMP_BRIDGE_START, REGION_CENTERS, REGION_START, coastalHeight, islandSpots } from './layout'
import type { IslandTheme } from './themes'
import { DECORATION_MODELS } from './themes'
import { HEX_STAGE_RADIUS, standPoint } from './walker'
import { IslandKit as Kit, type IslandModels } from './kit'
import { archiveLandmark, stationHub, stationModule } from './landmarks'
import { campBank, campBridge, campLake, campLookout, coastalTerrain, trailSurface } from './terrain'
import { arcadeArena, arcadeMachine, archiveDistrict, circuitBridge, toyWorkshop } from './districts'
import { civicFloor, civicSite } from './civic-spaces'

export type { IslandModels } from './kit'
export type StopStatus = 'done' | 'current' | 'locked'

/** Deterministic randomness: the same island every visit. */
function seeded(seed = 7) {
  let value = seed
  return () => ((value = (value * 16807) % 2147483647) / 2147483647)
}

// ---- Decorations: Kenney models where the template has them, simple shapes otherwise ----
function decoration(kit: Kit, rand: () => number) {
  const names = DECORATION_MODELS[kit.theme.decoration]
  if (names.length) {
    const model = kit.model(names[Math.floor(rand() * names.length)], 1.1 + rand() * 0.4)
    if (model) { model.rotation.y = rand() * Math.PI * 2; return model }
  }
  const g = new THREE.Group(), r = rand()
  switch (kit.theme.decoration) {
    case 'neon': {
      const geo = new THREE.ConeGeometry(0.35, 1.1, 4)
      const body = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x120d3a })); body.position.y = 0.55; g.add(body)
      const edges = kit.neonEdges(geo, r > 0.72 ? 0xa850a3 : 0x326c9a); edges.position.y = 0.55; g.add(edges)
      break
    }
    case 'block': {
      const color = kit.theme.roofs[Math.floor(r * 4)]
      const plastic = kit.mat(color, { roughness: 0.43 })
      kit.at(g, new RoundedBoxGeometry(0.51, 0.25, 0.38, 1, 0.05), plastic, 0, 0.125, 0)
      kit.at(g, new THREE.CylinderGeometry(0.09, 0.1, 0.08, 10), plastic, 0, 0.272, 0)
      g.rotation.y = r * Math.PI
      break
    }
    case 'antenna': {
      const mast = kit.mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.9, 5), kit.mat(0xb8c8d0)); mast.position.y = 0.45; g.add(mast)
      const tip = kit.glowMesh(new THREE.SphereGeometry(0.09, 8, 6), r > 0.5 ? 0x5ce0ff : 0xff7a59); tip.position.y = 0.95; g.add(tip)
      const dish = kit.mesh(new THREE.ConeGeometry(0.22, 0.12, 10, 1, true), kit.mat(0xdbe9f0, { side: THREE.DoubleSide })); dish.position.y = 0.7; dish.rotation.x = 0.9; g.add(dish)
      break
    }
    case 'crystal': {
      const c = kit.mesh(new THREE.OctahedronGeometry(0.3 + r * 0.15, 0), kit.mat(r > 0.5 ? 0xb58de0 : 0x7fd6c2, { emissive: r > 0.5 ? 0x6a3fa0 : 0x2f8f7a, emissiveIntensity: 0.7 }))
      c.position.y = 0.55; c.scale.y = 1.6; c.userData.float = r * 6; g.add(c)
      break
    }
    default: {
      const trunk = kit.mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.45, 5), kit.mat(0x8a5a3a)); trunk.position.y = 0.22; g.add(trunk)
      const crown = kit.mesh(new THREE.IcosahedronGeometry(0.42 + r * 0.15, 0), kit.mat(0x4f9a5a)); crown.position.y = 0.75; g.add(crown)
    }
  }
  return g
}

// ---- Land ----
export interface IslandLand {
  root: THREE.Group
  regions: THREE.Group[]
  /** Separate stage tiles (neon template), shown once the teacher has made that lesson. */
  stages: THREE.Object3D[]
  /** Terrain outlines beyond the stops that the overview camera should frame. */
  cameraAnchors: { x: number; y: number; z: number }[][]
  boat: THREE.Object3D | null
  lake: ReturnType<typeof campLake> | null
  spots: IslandSpot[]
  dispose: () => void
}

export function buildLand(theme: IslandTheme, layout: IslandLayout, models: IslandModels): IslandLand {
  const kit = new Kit(theme, models)
  const rand = seeded()
  const spots = islandSpots(layout)
  const root = new THREE.Group()
  const regions = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); root.add(g); return g })
  const stages: THREE.Object3D[] = []
  const cameraAnchors: IslandLand['cameraAnchors'] = []
  let boat: THREE.Object3D | null = null
  let lake: IslandLand['lake'] = null

  const stands = spots.map(p => standPoint(p, layout))
  const decorate = (spot: IslandSpot, g: THREE.Group, near: boolean) => {
    for (let k = 0; k < 3; k++) {
      const a = rand() * Math.PI * 2, d = near ? 0.6 + rand() * 0.4 : 1.6 + rand() * 0.8
      const x = spot.x + Math.cos(a) * d, z = spot.z + Math.sin(a) * d
      // Keep the player's spot at every stop clear
      if (stands.some(p => Math.hypot(p.x - x, p.z - z) < 1.1)) continue
      const deco = decoration(kit, rand)
      deco.position.set(x, layout === 'archipelago' ? coastalHeight(spot.region, x, z) : spot.y, z)
      g.add(deco)
    }
  }
  const blob = (g: THREE.Group, x: number, z: number, top: number, radius: number, color: number, seg = 9) => {
    const h = top + 1.2
    const land = kit.mesh(new THREE.CylinderGeometry(radius, radius * 1.12, h, seg), kit.mat(color), false, false)
    land.position.set(x, top - h / 2, z); land.rotation.y = rand() * Math.PI; g.add(land)
    const beach = kit.mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.3, 0.9, seg), kit.mat(theme.base), false, false)
    beach.position.set(x, -0.5, z); beach.rotation.y = land.rotation.y; g.add(beach)
    if (theme.shallow !== undefined) g.add(shoal(x, z, radius * 1.25, radius * 2.1, theme.shallow))
  }
  const dockAt = (g: THREE.Group, spot: IslandSpot) => {
    const wood = kit.mat(0xa8744a)
    for (let k = 0; k < 6; k++) { const plank = kit.mesh(new THREE.BoxGeometry(1.1, 0.08, 0.32), wood); plank.position.set(spot.x, 0.05, spot.z + 2.2 + k * 0.42); g.add(plank) }
    boat = kit.model('canoe', 1.4)
    if (!boat) {
      const fallback = new THREE.Group()
      fallback.add(kit.mesh(new THREE.BoxGeometry(0.7, 0.3, 1.5), kit.mat(theme.roofs[0])))
      boat = fallback
    }
    boat.position.set(spot.x + 1.6, -0.25, spot.z + 4.6)
    g.add(boat)
  }

  if (layout === 'streets' || layout === 'exhibits') {
    regions.forEach((group, region) => {
      cameraAnchors[region] = civicFloor(kit, group, layout, spots[REGION_START[region]])
    })
  } else if (layout === 'plates') {
    const studGeo = new THREE.CylinderGeometry(0.155, 0.17, 0.1, 12)
    regions.forEach((g, r) => {
      const pts = spots.filter(p => p.region === r), top = pts[0].y, z = pts[0].z
      const minX = Math.min(...pts.map(p => p.x)) - 1.6, maxX = Math.max(...pts.map(p => p.x)) + 1.6
      const width = maxX - minX, cx = (minX + maxX) * 0.5
      const plastic = kit.mat(theme.grass[r], { roughness: 0.42 })
      const side = kit.mat(new THREE.Color(theme.grass[r]).multiplyScalar(0.63).getHex(), { roughness: 0.46 })
      kit.at(g, new RoundedBoxGeometry(width, top + 0.62, 3.36, 1, 0.12), side, cx, (top - 0.62) / 2, z, false)
      kit.at(g, new RoundedBoxGeometry(width + 0.03, 0.31, 3.43, 1, 0.11), plastic, cx, top - 0.155, z, false)
      for (let k = 0; k < Math.round(width / 1.17); k++) {
        for (const offset of [-1.32, 1.32]) {
          kit.at(g, studGeo, plastic, minX + 0.58 + k * 1.17, top + 0.045, z + offset, false)
        }
      }
      pts.forEach(p => decorate(p, g, true))
      const workshop = toyWorkshop(kit, r)
      workshop.position.set((pts[1].x + pts[2].x) / 2, top, z - 1.24)
      workshop.rotation.y = r >= 2 ? -0.16 : 0
      g.add(workshop)
    })
    const start = spots[0]
    const plastic = kit.mat(0x7454dc, { roughness: 0.42 })
    const tile = new RoundedBoxGeometry(1.2, 0.32, 0.52, 1, 0.075)
    for (let k = 0; k < 4; k++) {
      const z = start.z + 1.82 + k * 0.45
      const y = start.y - 0.16 - k * 0.14
      kit.at(regions[0], tile, plastic, start.x, y, z)
      for (const offset of [-0.32, 0.32]) kit.at(regions[0], studGeo, plastic, start.x + offset, y + 0.18, z, false)
    }
  } else if (layout === 'hexes') {
    spots.forEach((p, i) => {
      const stage = new THREE.Group()
      stage.userData.spotIndex = i
      regions[p.region].add(stage)
      stages.push(stage)
      const arena = p.region === 3
      const radius = arena ? HEX_STAGE_RADIUS - 0.07 : HEX_STAGE_RADIUS
      const tile = new THREE.CylinderGeometry(radius, radius - 0.12, 0.31, 6)
      if (!arena) {
        const base = kit.mat(theme.base, { roughness: 0.55, metalness: 0.22 })
        kit.at(stage, new THREE.CylinderGeometry(radius - 0.13, radius - 0.33, 0.33, 6), base,
          p.x, p.y - 0.42, p.z, false)
      }
      kit.at(stage, tile, kit.mat(theme.grass[p.region]), p.x, p.y - 0.155, p.z, false)
      const trim = arena ? 0x816084 : p.region === 1 ? 0x528cb3 : 0x4288b8
      const rim = kit.glowMesh(new THREE.RingGeometry(radius - 0.14, radius - 0.075, 6, 1, Math.PI / 2), trim)
      rim.rotation.x = -Math.PI / 2
      rim.position.set(p.x, p.y + 0.008, p.z)
      stage.add(rim)
      const previous = spots[i - 1]
      if ((p.region === 1 || p.region === 2) && previous?.region === p.region) {
        circuitBridge(kit, stage, previous, p)
      }
      if (i === 0) {
        const cabinets = arcadeMachine(kit, 0, 0)
        cabinets.position.set(p.x - 0.71, p.y, p.z - 0.69)
        cabinets.rotation.y = 0.33
        cabinets.scale.setScalar(0.87)
        stage.add(cabinets)
      } else if (!arena && rand() < 0.5) {
        const accent = decoration(kit, rand)
        accent.position.set(p.x + 0.8, p.y, p.z - 0.83)
        accent.scale.setScalar(0.67)
        stage.add(accent)
      }
    })
    regions[3].add(arcadeArena(kit, spots.filter(p => p.region === 3)))
  } else if (layout === 'floaters' || layout === 'station') {
    REGION_CENTERS[layout].forEach(([cx, cz, cy], r) => {
      const g = regions[r]
      if (layout === 'floaters') {
        const { ground, outline } = archiveDistrict(kit, r)
        ground.position.set(cx, cy, cz)
        g.add(ground)
        cameraAnchors[r] = outline.map(([x, z]) => ({ x: x + cx, y: cy, z: z + cz }))
        const landmark = archiveLandmark(kit, r)
        landmark.position.set(cx, cy, cz)
        g.add(landmark)
        spots.filter(p => p.region === r).forEach(p => decorate(p, g, true))
      } else {
        const { module, anchors } = stationModule(kit, cx, cy, cz, r)
        const antenna = decoration(kit, rand)
        antenna.position.set(r % 2 ? 2.72 : -2.72, 0, -2.8)
        module.add(antenna)
        g.add(module)
        cameraAnchors[r] = anchors
      }
    })
    if (layout === 'station') regions[0].add(stationHub(kit))
  } else if (layout === 'lake') {
    const bridgeStart = spots[CAMP_BRIDGE_START], bridgeEnd = spots[CAMP_BRIDGE_START + 1]
    const valley = (bridgeStart.x + bridgeEnd.x) / 2
    const trees = DECORATION_MODELS.pine.slice(0, 3)
    const bank = (spot: IslandSpot, radius: number, ravine: boolean) => {
      const group = regions[spot.region]
      if (ravine) campBank(kit, group, spot, radius, valley)
      else blob(group, spot.x, spot.z, spot.y, radius, theme.grass[spot.region])
    }
    spots.forEach((spot, i) => {
      const group = regions[spot.region], next = spots[i + 1]
      const ravine = i >= CAMP_BRIDGE_START - 1 && i <= CAMP_BRIDGE_START + 2
      bank(spot, 2.39 + rand() * 0.48, ravine)
      if (next && i !== CAMP_BRIDGE_START) {
        bank({ x: (spot.x + next.x) / 2, z: (spot.z + next.z) / 2, y: Math.min(spot.y, next.y), region: spot.region },
          2.16, i === CAMP_BRIDGE_START - 1 || i === CAMP_BRIDGE_START + 1)
      }
      const angle = Math.atan2(spot.z, spot.x)
      const grove = spot.region === 1 ? 4 : i === 2 || i === 11 || i === 14 ? 2 : 0
      for (let k = 0; k < grove; k++) {
        const bearing = angle + (k - (grove - 1) / 2) * 0.27
        const dist = 1.04 + rand() * 1.27
        const x = spot.x + Math.cos(bearing) * dist, z = spot.z + Math.sin(bearing) * dist
        if (stands.some(stand => Math.hypot(stand.x - x, stand.z - z) < 1.23)) continue
        if (ravine && Math.abs(x - valley) < 1.32) continue
        const tree = kit.model(trees[Math.floor(rand() * trees.length)], 1.18 + rand() * 0.75)
        if (tree) {
          tree.position.set(x, spot.y, z)
          tree.rotation.y = rand() * Math.PI * 2
          group.add(tree)
        }
      }
      if (spot.region === 2) {
        const rock = kit.model('rock_largeA', i === CAMP_BRIDGE_START || i === CAMP_BRIDGE_START + 1 ? 2.2 : 1.45)
        if (rock) {
          rock.position.set(spot.x + Math.cos(angle - 0.2) * 1.45, spot.y - 0.08, spot.z + Math.sin(angle - 0.2) * 1.45)
          rock.rotation.y = angle
          group.add(rock)
        }
      } else if (i === 1 || i === 3 || i === 15) {
        const flowers = kit.model('flower_yellowA', 1.45)
        if (flowers) {
          flowers.position.set(spot.x + Math.cos(angle) * 1.65, spot.y, spot.z + Math.sin(angle) * 1.65)
          group.add(flowers)
        }
      }
    })
    kit.at(regions[0], new THREE.CylinderGeometry(5.6, 5.6, 1.55, 16), kit.mat(theme.grass[0]), 0, -0.425, 0, false)
    lake = campLake(kit, regions[0])
    campBridge(kit, regions[2], stands[CAMP_BRIDGE_START], stands[CAMP_BRIDGE_START + 1])
    const peak = spots[spots.length - 1]
    const outward = Math.atan2(peak.z, peak.x)
    campLookout(kit, regions[3], peak)
    cameraAnchors[3] = [{
      x: peak.x + Math.cos(outward) * 2.62, y: peak.y - 0.55, z: peak.z + Math.sin(outward) * 2.62,
    }]
    dockAt(regions[0], spots[0])
  } else { // archipelago: a main island with islets around it
    regions.forEach((group, region) => {
      const plots = spots.filter(spot => spot.region === region)
      const last = plots[plots.length - 1]
      const next = spots[spots.indexOf(last) + 1]
      const transition = next ? [{ x: (last.x + next.x) * 0.5, y: last.y, z: (last.z + next.z) * 0.5, region }] : []
      group.add(coastalTerrain(kit, [...plots, ...transition], region === 1 ? 2.42 : 2.3, region, true))
      plots.forEach(spot => decorate(spot, group, false))
    })
    const islets = [[-9.2, 8.7], [10.7, 5.6], [-8.6, -6.9], [9.3, -3.3]] as const
    islets.forEach(([x, z], region) => {
      const y = 0.22, group = regions[region]
      group.add(coastalTerrain(kit, [{ x, y, z, region }], 1.32 + rand() * 0.6, region))
      const palm = kit.model('tree_palmTall', 1.5) ?? decoration(kit, rand)
      palm.position.set(x, y, z)
      group.add(palm)
    })
    const harbor = kit.mat(0xa67b50)
    const start = spots[0]
    const headland = spots[spots.length - 1]
    const ledge = kit.mat(0xa0a69c)
    for (const [dx, dz, size] of [[0.13, -1.65, 0.65], [-0.55, -1.52, 0.48], [0.69, -1.47, 0.5]]) {
      const outcrop = kit.at(regions[3], new THREE.DodecahedronGeometry(size, 0), ledge,
        headland.x + dx, headland.y - 0.21, headland.z + dz)
      outcrop.scale.set(0.79, 0.61, 1.28)
    }
    kit.at(regions[0], new THREE.BoxGeometry(2, 0.14, 1.27), harbor, start.x, start.y - 0.035, start.z + 1.14)
    for (const x of [-0.87, 0.87]) kit.at(regions[0], new THREE.CylinderGeometry(0.065, 0.075, 0.63, 7), harbor, start.x + x, start.y + 0.2, start.z + 1.63)
    dockAt(regions[0], spots[0])
  }

  return { root, regions, stages, cameraAnchors, boat, lake, spots, dispose: () => disposeObject(root) }
}

// ---- Buildings, one per lesson ----
function building(kit: Kit, region: number, intro: boolean, variant: number) {
  const t = kit.theme, g = new THREE.Group()
  const roofColor = t.roofs[region], alt = t.roofs[(region + 1) % 4]
  const wall = kit.mat(t.wall), roof = kit.mat(roofColor, { glowable: true })
  const win = kit.mat(0xffd77a, { emissive: 0xffb84a, emissiveIntensity: 0.8 })
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, ry = 0) => { const m = kit.mesh(geo, material); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m }
  const glow = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => { const m = kit.glowMesh(geo, color); m.position.set(x, y, z); g.add(m); return m }
  switch (t.building) {
    case 'block': {
      const plastic = kit.mat(roofColor, { roughness: 0.42 })
      const insert = kit.mat(alt, { roughness: 0.43 })
      add(new RoundedBoxGeometry(1, 0.27, 0.83, 1, 0.05), wall, 0, 0.135, 0)
      const stud = new THREE.CylinderGeometry(0.1, 0.115, 0.08, 12)
      for (const x of [-0.33, 0, 0.33]) add(stud, wall, x, 0.31, 0.3)
      if (variant === 0) {
        add(new RoundedBoxGeometry(0.67, 0.47, 0.48, 1, 0.065), plastic, -0.04, 0.48, -0.08)
        add(new RoundedBoxGeometry(0.33, 0.26, 0.34, 1, 0.05), insert, 0.05, 0.84, -0.08, 0.22)
        add(stud, insert, 0.05, 1, -0.08)
      } else if (variant === 1) {
        add(new RoundedBoxGeometry(0.39, 0.69, 0.38, 1, 0.065), plastic, -0.24, 0.61, -0.08)
        add(new RoundedBoxGeometry(0.39, 0.3, 0.38, 1, 0.065), insert, 0.24, 0.42, -0.08)
        add(stud, plastic, -0.24, 0.99, -0.08)
        add(stud, insert, 0.24, 0.6, -0.08)
      } else {
        add(new RoundedBoxGeometry(0.83, 0.27, 0.48, 1, 0.065), plastic, 0, 0.41, -0.05)
        add(new RoundedBoxGeometry(0.46, 0.43, 0.38, 1, 0.065), insert, 0, 0.75, -0.05)
        add(stud, insert, 0, 1, -0.05)
      }
      break
    }
    case 'neon':
      g.add(arcadeMachine(kit, region, variant))
      break
    case 'tent': {
      const tent = kit.model(variant === 1 ? 'tent_smallClosed' : 'tent_detailedOpen', 1.3)
      if (tent && variant !== 2) { tent.rotation.y = Math.PI; g.add(tent) }
      else if (variant === 2) { add(new THREE.BoxGeometry(0.9, 0.55, 0.7), kit.mat(0x9c6b3f), 0, 0.28, 0); add(new THREE.ConeGeometry(0.7, 0.45, 4), roof, 0, 0.78, 0, Math.PI / 4); add(new THREE.BoxGeometry(0.12, 0.3, 0.12), kit.mat(0x7d7a6a), 0.25, 0.95, -0.1); add(new THREE.BoxGeometry(0.18, 0.18, 0.02), win, -0.2, 0.32, 0.36) }
      else add(new THREE.ConeGeometry(0.62, 0.95, 4), roof, 0, 0.47, 0, Math.PI / 4)
      const fire = kit.model('campfire_stones', 1.2)
      if (fire) { fire.position.set(0.85, 0, 0.5); g.add(fire) }
      const flame = kit.glowMesh(new THREE.ConeGeometry(0.1, 0.28, 6), 0xffa23a); flame.position.set(0.85, 0.18, 0.5); flame.userData.flicker = true; g.add(flame)
      break
    }
    case 'tower': {
      const kind = variant === 2 ? 2 : variant === 1 ? 1 : 0
      const landmark = archiveLandmark(kit, kind)
      landmark.scale.setScalar(kind === 0 ? 0.51 : 0.65)
      g.add(landmark)
      break
    }
    case 'dome':
      if (variant === 0) { add(new THREE.CylinderGeometry(0.55, 0.6, 0.3, 14), wall, 0, 0.15, 0); add(new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), kit.mat(roofColor, { transparent: true, opacity: 0.75, emissive: roofColor, emissiveIntensity: 0.35 }), 0, 0.3, 0) }
      else if (variant === 1) { add(new THREE.BoxGeometry(0.7, 0.5, 0.6), wall, 0, 0.25, 0); ([-1, 1] as const).forEach(d => { const panel = add(new THREE.BoxGeometry(0.5, 0.03, 0.35), kit.mat(0x2b5f9a, { emissive: 0x1d4a7a, emissiveIntensity: 0.4 }), d * 0.65, 0.55, 0); panel.rotation.z = d * 0.4 }); glow(new THREE.BoxGeometry(0.5, 0.06, 0.02), roofColor, 0, 0.35, 0.31) }
      else { add(new THREE.CylinderGeometry(0.3, 0.34, 1.3, 12), wall, 0, 0.65, 0); add(new THREE.SphereGeometry(0.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), kit.mat(roofColor), 0, 1.3, 0); const band = glow(new THREE.TorusGeometry(0.33, 0.035, 6, 24), roofColor, 0, 0.8, 0); band.rotation.x = Math.PI / 2 }
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), kit.mat(0xb8c8d0), 0.35, 0.9, 0)
      glow(new THREE.SphereGeometry(0.06, 8, 6), 0xff7a59, 0.35, 1.22, 0)
      break
    default: // hut
      if (variant === 1) { add(new THREE.BoxGeometry(0.8, 1.1, 0.75), wall, 0, 0.55, 0); add(new THREE.ConeGeometry(0.66, 0.5, 4), roof, 0, 1.35, 0, Math.PI / 4); add(new THREE.BoxGeometry(0.18, 0.18, 0.02), win, 0.18, 0.8, 0.38); add(new THREE.BoxGeometry(0.18, 0.18, 0.02), win, -0.18, 0.8, 0.38) }
      else { add(new THREE.BoxGeometry(0.9, 0.7, 0.8), wall, 0, 0.35, 0); add(new THREE.ConeGeometry(0.74, 0.55, 4), roof, 0, 0.97, 0, Math.PI / 4); add(new THREE.BoxGeometry(0.2, 0.2, 0.02), win, 0.18, 0.42, 0.41) }
      add(new THREE.BoxGeometry(0.2, 0.34, 0.02), kit.mat(0x8a5a3a), -0.2, 0.17, 0.41)
      if (variant === 2) { add(new THREE.BoxGeometry(0.45, 0.4, 0.5), kit.mat(0xe9dcc4), 0.68, 0.2, 0.05); add(new THREE.ConeGeometry(0.4, 0.3, 4), kit.mat(alt), 0.68, 0.55, 0.05, Math.PI / 4) }
  }
  if (intro && (t.building === 'hut' || t.building === 'tent')) {
    const sign = kit.model('sign', 1.3)
    if (sign) { sign.position.set(-0.8, 0, 0.5); g.add(sign) }
    else { add(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), kit.mat(0x8a5a3a), -0.75, 0.4, 0.45); add(new THREE.BoxGeometry(0.5, 0.25, 0.04), kit.mat(t.roofs[0]), -0.75, 0.72, 0.47) }
  }
  return g
}

function finalBuilding(kit: Kit, region: number) {
  const t = kit.theme, g = new THREE.Group()
  const wall = kit.mat(t.wall), roof = kit.mat(t.roofs[3], { glowable: true })
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, ry = 0) => { const m = kit.mesh(geo, material); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m }
  const glow = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => { const m = kit.glowMesh(geo, color); m.position.set(x, y, z); g.add(m); return m }
  switch (t.final) {
    case 'stack': {
      add(new RoundedBoxGeometry(1.77, 0.19, 1.07, 1, 0.055), kit.mat(t.roofs[1]), 0, 0.095, 0)
      if (region < 3) {
        const toy = toyWorkshop(kit, 3)
        toy.scale.setScalar(0.77)
        toy.position.y = 0.17
        g.add(toy)
      } else {
        const plastic = kit.mat(0xf6bb4a, { roughness: 0.38 })
        add(new RoundedBoxGeometry(0.67, 0.24, 0.59, 1, 0.05), plastic, 0, 0.31, 0)
        add(new THREE.CylinderGeometry(0.17, 0.23, 0.52, 8), plastic, 0, 0.68, 0)
        add(new THREE.TorusGeometry(0.36, 0.095, 6, 18, Math.PI), plastic, 0, 1.01, 0)
        add(new THREE.CylinderGeometry(0.135, 0.144, 0.11, 10), wall, 0, 1.18, 0)
      }
      break
    }
    case 'castle': {
      const trim = kit.mat(0x59416e, { metalness: 0.24, roughness: 0.5 })
      add(new THREE.BoxGeometry(1.82, 0.14, 1.42), trim, 0, 0.07, 0)
      add(new THREE.BoxGeometry(1.46, 0.91, 1.18), wall, 0, 0.59, 0)
      add(new THREE.BoxGeometry(1.21, 0.63, 0.89), wall, 0, 1.26, -0.09)
      add(new THREE.BoxGeometry(0.78, 0.73, 0.25), trim, 0, 0.51, 0.57)
      glow(new THREE.BoxGeometry(0.46, 0.43, 0.03), 0xe370b7, 0, 0.42, 0.705)
      glow(new THREE.BoxGeometry(0.65, 0.07, 0.03), 0x69cfe8, 0, 0.82, 0.716)
      for (const x of [-0.7, 0.7]) {
        for (const z of [-0.5, 0.5]) {
          add(new THREE.CylinderGeometry(0.23, 0.29, 1.25, 6), wall, x, 0.7, z)
          add(new THREE.CylinderGeometry(0.27, 0.26, 0.15, 6), trim, x, 1.37, z)
          glow(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 6), 0x69cfe8, x, 1.46, z)
        }
      }
      glow(new THREE.TorusGeometry(0.35, 0.055, 8, 24), 0xffd886, 0, 1.99, -0.03).userData.spinY = 0.02
      break
    }
    case 'summit': {
      const stone = kit.mat(0x8c8a76)
      add(new THREE.DodecahedronGeometry(0.52, 0), stone, 0, 0.31, 0).scale.y = 0.67
      add(new THREE.DodecahedronGeometry(0.34, 0), stone, -0.07, 0.62, -0.05).scale.y = 0.58
      add(new THREE.CylinderGeometry(0.035, 0.045, 1.42, 7), kit.mat(0x745432), 0, 0.92, 0)
      add(new THREE.BoxGeometry(0.69, 0.35, 0.031), kit.mat(0xe3ad48), 0.33, 1.43, 0).userData.wave = true
      const fire = kit.model('campfire_stones', 1.2); if (fire) { fire.position.set(0.9, 0, 0.6); g.add(fire) }
      glow(new THREE.ConeGeometry(0.14, 0.35, 6), 0xffa23a, 0.9, 0.22, 0.6).userData.flicker = true
      break
    }
    case 'spire': {
      const hall = archiveLandmark(kit, 3, true)
      hall.scale.setScalar(1.22)
      g.add(hall)
      break
    }
    case 'rocket': {
      const pad = kit.mat(0x293d51)
      const red = kit.mat(0xe5764c)
      const foil = kit.mat(0xc8d9e4, { roughness: 0.42, metalness: 0.32 })
      add(new THREE.CylinderGeometry(0.96, 1.04, 0.18, 12), pad, 0, 0.09, 0)
      add(new THREE.CylinderGeometry(0.26, 0.37, 1.46, 14), wall, 0, 1.02, 0)
      add(new THREE.CylinderGeometry(0.3, 0.33, 0.17, 14), foil, 0, 0.98, 0)
      add(new THREE.ConeGeometry(0.26, 0.72, 14), red, 0, 2.1, 0)
      add(new THREE.CylinderGeometry(0.34, 0.25, 0.26, 12), pad, 0, 0.26, 0)
      for (let k = 0; k < 3; k++) {
        const angle = k * Math.PI * 2 / 3
        const fin = add(new THREE.BoxGeometry(0.43, 0.29, 0.095), red, Math.cos(angle) * 0.36, 0.52, Math.sin(angle) * 0.36, -angle)
        fin.rotation.z = 0.32
      }
      add(new THREE.SphereGeometry(0.12, 10, 8), kit.mat(0x54b3cf, { emissive: 0x376486, emissiveIntensity: 0.28 }), 0, 1.43, 0.255)
      break
    }
    default: { // lighthouse
      for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.42 - k * 0.05, 0.47 - k * 0.05, 0.6, 8), k % 2 ? kit.mat(0xd8664a) : wall, 0, 0.3 + k * 0.6, 0)
      glow(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 8), 0xffd77a, 0, 2.6, 0)
      add(new THREE.ConeGeometry(0.4, 0.45, 8), roof, 0, 3.02, 0)
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }))
      beam.rotation.z = Math.PI / 2; beam.position.set(2.5, 2.6, 0)
      const pivot = new THREE.Group(); pivot.add(beam); pivot.userData.spinY = 0.012; g.add(pivot)
    }
  }
  return g
}

function construction(kit: Kit) {
  const t = kit.theme, g = new THREE.Group()
  const pad = kit.mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.08, 10), kit.mat(t.path)); pad.position.y = 0.04; g.add(pad)
  const frame = t.glow ? new THREE.MeshBasicMaterial({ color: t.ring, toneMapped: false }) : kit.mat(t.outline !== undefined ? t.roofs[0] : 0xa8744a)
  ;([[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]] as const).forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.8, 0.07), frame); p.position.set(x, 0.44, z); p.castShadow = true; g.add(p) })
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.07), frame); beam.position.y = 0.82; g.add(beam)
  const logs = t.glow || t.building === 'block' ? null : kit.model('log_stack', 0.9)
  if (logs) { logs.position.set(0.6, 0, 0.45); g.add(logs) }
  else if (t.building === 'block') {
    const plastic = kit.mat(t.roofs[1], { roughness: 0.43 })
    kit.at(g, new RoundedBoxGeometry(0.4, 0.26, 0.3, 1, 0.04), plastic, 0.61, 0.13, 0.5)
    for (const x of [0.52, 0.7]) kit.at(g, new THREE.CylinderGeometry(0.056, 0.063, 0.065, 10), plastic, x, 0.28, 0.5)
  } else { const crate = kit.mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), kit.mat(t.roofs[1], { glowable: true })); crate.position.set(0.55, 0.14, 0.45); g.add(crate) }
  return g
}

function lockedPlot(kit: Kit) {
  const t = kit.theme, g = new THREE.Group()
  const pad = kit.mesh(new THREE.CylinderGeometry(0.6, 0.65, 0.06, 10), kit.mat(t.path)); pad.position.y = 0.03; g.add(pad)
  const fog = new THREE.MeshStandardMaterial({ color: t.fogPuff, transparent: true, opacity: 0.5, flatShading: true, depthWrite: false, emissive: t.glow ? t.fogPuff : 0x000000, emissiveIntensity: t.glow ? 0.4 : 0 })
  ;([[0, 0.55, 0, 0.55], [0.35, 0.45, 0.1, 0.4], [-0.32, 0.5, -0.05, 0.42]] as const).forEach(([x, y, z, r]) => { const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), fog); puff.position.set(x, y, z); g.add(puff) })
  return g
}

// ---- Route: stones between plots and one building site per lesson ----
export interface IslandRouteStop { status: StopStatus; intro: boolean; final: boolean }
export interface IslandRoute {
  root: THREE.Group
  /** World position for each lesson's label, above its building. */
  labels: THREE.Vector3[]
  dispose: () => void
}

export function buildRoute(theme: IslandTheme, spots: IslandSpot[], stops: IslandRouteStop[], models: IslandModels): IslandRoute {
  const kit = new Kit(theme, models)
  const root = new THREE.Group()
  const doneStone = kit.mat(theme.pathDone, { glowable: theme.building !== 'neon' }), todoStone = kit.mat(theme.path)
  const floorLayout = theme.building === 'city' ? 'streets' : theme.building === 'display' ? 'exhibits' : null
  for (let i = 0; i < stops.length - 1; i++) {
    const a = spots[i], b = spots[i + 1]
    const material = stops[i].status === 'done' ? doneStone : todoStone
    if (floorLayout) {
      const from = standPoint(a, floorLayout), to = standPoint(b, floorLayout)
      kit.at(root, trailSurface(from, to, floorLayout === 'streets' ? 0.11 : 0.05), material, 0, 0.028, 0, false)
      continue
    }
    if (theme.building === 'tent' && i === CAMP_BRIDGE_START) continue
    const onCoastalSlope = theme.building === 'hut' && a.region === b.region
    const onLevelTrail = theme.building === 'tent' && a.y === b.y
    if (onCoastalSlope || onLevelTrail) {
      kit.at(root, trailSurface(a, b, 0.39), material, 0, 0, 0, false)
      continue
    }
    for (let k = 1; k < 5; k++) {
      const t = k / 5
      const geo = theme.building === 'dome' ? new THREE.BoxGeometry(0.16, 0.045, 0.25)
        : theme.outline !== undefined ? new THREE.BoxGeometry(0.36, 0.08, 0.36) : new THREE.CylinderGeometry(0.22, 0.24, 0.08, 7)
      const stone = kit.mesh(geo, material, false, false)
      stone.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 0.04, a.z + (b.z - a.z) * t)
      stone.rotation.y = theme.building === 'dome' ? Math.atan2(b.x - a.x, b.z - a.z) : t * 3
      root.add(stone)
    }
  }
  const labels = stops.map((stop, i) => {
    const spot = spots[i]
    const site = floorLayout ? civicSite(kit, spot.region, i, stop.status, stop.intro, stop.final)
      : stop.status === 'done'
      ? stop.final ? finalBuilding(kit, spot.region) : building(kit, spot.region, stop.intro, i % 3)
      : stop.status === 'current' ? construction(kit) : lockedPlot(kit)
    site.position.set(spot.x, spot.y, spot.z)
    if (!floorLayout) site.rotation.y = Math.atan2(-spot.x, 12 - spot.z) * 0.6
    // Fit the final marker to the sculpture that is actually displayed.
    let lift = stop.status === 'done' ? 2.5 : 1.4
    if (floorLayout || (stop.final && stop.status === 'done')) {
      lift = theme.final === 'rocket' ? 4.3 : Math.max(2.2, new THREE.Box3().setFromObject(site).max.y - spot.y + 0.34)
    }
    root.add(site)
    return new THREE.Vector3(spot.x, spot.y + lift, spot.z)
  })
  return { root, labels, dispose: () => disposeObject(root) }
}

/**
 * Shallow water around an island: a ring that fades from the shore colour to clear, so the
 * coast reads at a glance. It sits just above the highest wave, so the waves never hide it.
 */
function shoal(x: number, z: number, inner: number, outer: number, color: number) {
  const geo = new THREE.RingGeometry(inner, outer, 40, 1)
  const c = new THREE.Color(color), alpha: number[] = []
  const pos = geo.attributes.position
  for (let k = 0; k < pos.count; k++) {
    const fade = Math.hypot(pos.getX(k), pos.getY(k)) < (inner + outer) / 2 ? 0.75 : 0
    alpha.push(c.r, c.g, c.b, fade)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(alpha, 4))
  const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
  ring.rotation.x = -Math.PI / 2
  ring.position.set(x, SHOAL_Y, z)
  return ring
}
/** Waves reach about -0.13; the shoal floats just over them. */
const SHOAL_Y = -0.1

/** Frees GPU memory; shared model geometry is left alone (it belongs to the loader cache). */
export function disposeObject(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  object.traverse(o => {
    const mesh = o as THREE.Mesh
    if (o.userData.shared || isModelGeometry(mesh)) return
    if (mesh.geometry) geometries.add(mesh.geometry)
    if (mesh.material) {
      const owned = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      owned.forEach(material => materials.add(material))
    }
  })
  geometries.forEach(geometry => geometry.dispose())
  materials.forEach(material => material.dispose())
}
function isModelGeometry(mesh: THREE.Mesh) {
  return !!mesh.geometry?.userData?.fromModel
}

/** Marks a loaded model's geometry/materials as shared, so disposing a scene keeps them. */
export function markShared(model: THREE.Object3D) {
  model.traverse(o => {
    const mesh = o as THREE.Mesh
    if (mesh.geometry) mesh.geometry.userData.fromModel = true
  })
  return model
}

/** Advances the small looping animations tagged on the scene (spin, float, flicker, flag wave). */
export function animateIsland(root: THREE.Object3D, time: number) {
  root.traverse(o => {
    if (o.userData.spinY) o.rotation.y += o.userData.spinY
    if (o.userData.float !== undefined) o.position.y += Math.sin(time * 1.5 + o.userData.float) * 0.002
    if (o.userData.flicker) o.scale.y = 0.85 + Math.abs(Math.sin(time * 9 + o.id)) * 0.3
    if (o.userData.wave) o.rotation.y = Math.sin(time * 2) * 0.25
  })
}
