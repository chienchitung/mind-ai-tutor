import * as THREE from 'three'
import type { IslandKit } from './kit'
import { AISLE_OFFSET, FLOOR_DEPTH, FLOOR_WIDTH, type IslandSpot } from './layout'

type FloorLayout = keyof typeof FLOOR_DEPTH
type SiteState = 'done' | 'current' | 'locked'

function box(kit: IslandKit, group: THREE.Group, material: THREE.Material, size: [number, number, number], at: [number, number, number], shadow = true) {
  return kit.at(group, new THREE.BoxGeometry(...size), material, ...at, shadow)
}

function streetTree(kit: IslandKit, group: THREE.Group, x: number, y: number, z: number, foliage: number) {
  kit.at(group, new THREE.CylinderGeometry(0.075, 0.095, 0.8, 6), kit.mat(0x795c46), x, y + 0.4, z)
  const crown = kit.at(group, new THREE.IcosahedronGeometry(0.55, 0), kit.mat(foliage), x, y + 0.98, z)
  crown.scale.y = 1.14
}

function streetscape(kit: IslandKit, group: THREE.Group, spot: IslandSpot) {
  const { y, z, region } = spot
  const road = kit.mat(0x5c6766)
  const curb = kit.mat(0xd8d3bb)
  const paint = kit.mat(0xffe7ba)
  const park = kit.mat(kit.theme.grass[region])
  const lane = z + AISLE_OFFSET
  box(kit, group, road, [17.9, 0.017, 1.7], [0, y + 0.009, lane], false)
  for (const side of [-1, 1]) {
    box(kit, group, road, [1.38, 0.017, FLOOR_DEPTH.streets], [side * 7.65, y + 0.009, z + 0.45], false)
    box(kit, group, curb, [14.05, 0.024, 0.12], [0, y + 0.015, lane + side * 0.93], false)
    for (let mark = 0; mark < 4; mark++) {
      box(kit, group, paint, [0.12, 0.008, 0.8], [side * (6.36 + mark * 0.25), y + 0.026, lane], false)
    }
  }
  for (const x of [-4.8, -2.4, 0, 2.4, 4.8]) box(kit, group, paint, [0.62, 0.008, 0.035], [x, y + 0.025, lane + 0.56], false)

  const structure = kit.mat(0x50605b)
  const lantern = kit.mat(0xffe5ad, { emissive: 0xffce8f, emissiveIntensity: 0.13 })
  for (const x of [-5, 0, 5]) {
    const lampZ = lane + 1.34
    kit.at(group, new THREE.CylinderGeometry(0.032, 0.047, 0.77, 6), structure, x, y + 0.385, lampZ)
    box(kit, group, lantern, [0.22, 0.12, 0.17], [x, y + 0.79, lampZ])
    if (x !== 0) {
      box(kit, group, park, [1.25, 0.04, 0.78], [x + 0.8, y + 0.02, z + 2.86], false)
      streetTree(kit, group, x + 0.8, y, z + 2.9, region === 2 ? 0x52754e : 0x739362)
    }
  }

  const facades = [0xb78369, 0x839d8c, 0xcab68e, 0x8da6a5]
  const facade = kit.mat(facades[region])
  const roof = kit.mat(0x84928a)
  const glass = kit.mat(0x506e6c, { roughness: 0.45 })
  for (const [x, w, h] of [[-4.7, 1.6, 2.05], [-2.6, 1.24, 2.68], [2.4, 1.56, 2.35], [4.65, 1.7, 1.65]]) {
    if (region === 2 && x > 0) {
      box(kit, group, park, [w + 0.32, 0.048, 1.48], [x, y + 0.024, z - 1.54], false)
      streetTree(kit, group, x, y, z - 1.54, x > 4 ? 0x80955a : 0x557f58)
      continue
    }
    box(kit, group, facade, [w, h, 1.18], [x, y + h / 2, z - 1.64])
    box(kit, group, roof, [w + 0.09, 0.09, 1.26], [x, y + h, z - 1.64])
    const panes = new THREE.BoxGeometry(0.19, 0.23, 0.024)
    for (const floor of [0.42, 0.87, 1.32, 1.77, 2.22]) {
      if (floor > h - 0.17) break
      for (const dx of [-0.34, 0, 0.34]) kit.at(group, panes, glass, x + dx, y + floor, z - 1.04, false)
    }
  }
}

function galleryInterior(kit: IslandKit, group: THREE.Group, spot: IslandSpot) {
  const { y, z, region } = spot
  const plaster = kit.mat(kit.theme.wall)
  const trim = kit.mat(0x765f4e)
  const brass = kit.mat(0xc4a371, { roughness: 0.55, metalness: 0.18 })
  const carpet = kit.mat(kit.theme.roofs[region])
  // Roofless rooms keep both the exhibits and the edge corridors in view.
  box(kit, group, plaster, [13.65, 1.83, 0.23], [0, y + 0.915, z - 1.64])
  box(kit, group, trim, [13.74, 0.085, 0.31], [0, y + 1.84, z - 1.64])
  box(kit, group, trim, [13.66, 0.09, 0.26], [0, y + 0.045, z - 1.62], false)
  box(kit, group, carpet, [13.35, 0.018, 1.14], [0, y + 0.009, z + AISLE_OFFSET], false)
  for (const side of [-1, 1]) {
    box(kit, group, brass, [13.32, 0.02, 0.035], [0, y + 0.012, z + AISLE_OFFSET + side * 0.48], false)
    box(kit, group, plaster, [0.32, 1.26, 3.88], [side * 8.99, y + 0.63, z + 0.17])
    box(kit, group, trim, [0.39, 0.075, 3.92], [side * 8.99, y + 1.27, z + 0.17])
    kit.at(group, new THREE.CylinderGeometry(0.16, 0.19, 1.76, 8), plaster, side * 8.72, y + 0.88, z - 1.55)
    box(kit, group, plaster, [2.03, 0.2, 0.4], [side * 7.74, y + 1.84, z - 1.55])
  }

  const color = kit.theme.roofs[region]
  const panels = [0x8c6557, 0xb3a477, 0x82988a, color]
  const panelPositions = [-4.8, -1.58, 1.58, 4.8]
  for (let i = 0; i < panelPositions.length; i++) {
    const x = panelPositions[i]
    const width = i % 2 ? 1.23 : 0.95
    box(kit, group, trim, [width + 0.09, 0.84, 0.064], [x, y + 1.08, z - 1.49])
    box(kit, group, kit.mat(0xdbc1a0), [width, 0.74, 0.035], [x, y + 1.08, z - 1.448], false)
    for (let j = 0; j < 3; j++) {
      const detail = kit.at(group, new THREE.CircleGeometry(0.14 + j * 0.065, j === 2 ? 4 : 12),
        kit.mat(panels[(i + j) % panels.length]), x + (j - 1) * 0.16, y + 1.02 + (j % 2) * 0.17, z - 1.426 + j * 0.002, false)
      detail.rotation.z = i * 0.55
    }
  }

  for (const x of [-4.15, 3.85]) {
    box(kit, group, trim, [1.25, 0.11, 0.47], [x, y + 0.33, z + 2.35])
    for (const dx of [-0.46, 0.46]) box(kit, group, brass, [0.08, 0.29, 0.34], [x + dx, y + 0.145, z + 2.35])
  }
}

export function civicFloor(kit: IslandKit, group: THREE.Group, layout: FloorLayout, spot: IslandSpot) {
  const centerZ = spot.z + 0.45
  const depth = FLOOR_DEPTH[layout]
  const color = kit.theme.grass[spot.region]
  const surface = kit.mat(color)
  const foundation = kit.mat(kit.theme.base)
  box(kit, group, foundation, [FLOOR_WIDTH, 0.45, depth], [0, spot.y - 0.365, centerZ], false)
  box(kit, group, surface, [FLOOR_WIDTH, 0.14, depth], [0, spot.y - 0.07, centerZ], false)
  if (layout === 'streets') streetscape(kit, group, spot)
  else galleryInterior(kit, group, spot)
  return [-FLOOR_WIDTH / 2, FLOOR_WIDTH / 2].flatMap(x => [-1, 1].map(side => ({
    x, y: spot.y - 0.56, z: centerZ + side * depth / 2,
  })))
}

function citySite(kit: IslandKit, region: number, index: number, state: SiteState, intro: boolean, final: boolean) {
  const group = new THREE.Group()
  const paint = new THREE.Color(kit.theme.roofs[region])
  if (state === 'locked') paint.lerp(new THREE.Color(0xb1b4ac), 0.68)
  const accent = kit.mat(paint.getHex())
  const wall = kit.mat(state === 'locked' ? 0xc7c6b6 : kit.theme.wall)
  const trim = kit.mat(0x4f6057)
  const windowColor = state === 'done' ? 0xffd58e : state === 'current' ? 0x89bab3 : 0x687c77
  const glass = kit.mat(windowColor, { emissive: windowColor, emissiveIntensity: state === 'done' ? 0.33 : 0 })
  box(kit, group, kit.mat(0xc8c1a8), [2, 0.09, 1.45], [0, 0.045, 0], false)

  if (final || index % 4 === 2) {
    box(kit, group, wall, [1.62, 1.1, 0.91], [0, 0.64, -0.1])
    box(kit, group, wall, [1.58, 0.14, 0.45], [0, 0.13, 0.57])
    box(kit, group, glass, [1.27, 0.61, 0.062], [0, 0.55, 0.385])
    for (const x of [-0.64, -0.22, 0.22, 0.64]) {
      kit.at(group, new THREE.CylinderGeometry(0.059, 0.077, 0.72, 8), wall, x, 0.56, 0.53)
    }
    box(kit, group, wall, [1.74, 0.16, 0.5], [0, 0.98, 0.46])
    const pediment = kit.at(group, new THREE.CylinderGeometry(0.51, 0.51, 1.8, 3), accent, 0, 1.23, -0.09)
    pediment.rotation.z = Math.PI / 2
    pediment.scale.x = 0.55
    if (final) {
      box(kit, group, wall, [0.65, 0.93, 0.67], [0, 1.69, -0.18])
      const clock = kit.mat(0xf8e8bd, { emissive: 0xffdd91, emissiveIntensity: state === 'done' ? 0.34 : 0 })
      const face = kit.at(group, new THREE.CylinderGeometry(0.2, 0.2, 0.035, 24), clock, 0, 1.79, 0.166)
      face.rotation.x = Math.PI / 2
      box(kit, group, trim, [0.025, 0.13, 0.018], [0, 1.84, 0.189])
      box(kit, group, trim, [0.104, 0.023, 0.018], [0.047, 1.79, 0.189])
      kit.at(group, new THREE.ConeGeometry(0.55, 0.49, 4), accent, 0, 2.37, -0.18).rotation.y = Math.PI / 4
    }
  } else if (intro || index % 4 === 1) {
    box(kit, group, wall, [1.5, 0.72, 0.83], [0, 0.45, -0.14])
    box(kit, group, accent, [1.61, 0.11, 0.96], [0, 0.85, -0.14])
    box(kit, group, glass, [0.84, 0.5, 0.041], [0, 0.47, 0.29])
    for (let i = 0; i < 7; i++) {
      const awning = box(kit, group, i % 2 ? wall : accent, [0.225, 0.065, 0.49],
        [(i - 3) * 0.225, 0.73, 0.48])
      awning.rotation.x = 0.16
    }
    if (intro) box(kit, group, trim, [0.68, 0.2, 0.06], [0, 0.99, 0.31])
    else {
      const crate = kit.mat(0xb88952)
      for (const x of [-0.61, 0.63]) box(kit, group, crate, [0.28, 0.27, 0.23], [x, 0.23, 0.52])
    }
  } else if (index % 4 === 3) {
    kit.at(group, new THREE.CylinderGeometry(0.53, 0.59, 0.17, 14), wall, 0, 0.16, 0.09)
    kit.at(group, new THREE.CylinderGeometry(0.46, 0.46, 0.036, 14), glass, 0, 0.26, 0.09, false)
    kit.at(group, new THREE.CylinderGeometry(0.065, 0.105, 0.4, 8), wall, 0, 0.45, 0.09)
    kit.at(group, new THREE.SphereGeometry(0.09, 8, 6), glass, 0, 0.67, 0.09)
    streetTree(kit, group, -0.58, 0.09, -0.34, state === 'locked' ? 0x9ba58a : 0x5b865b)
  } else {
    for (const [x, h] of [[-0.47, 1.32], [0.38, 1.78]]) {
      box(kit, group, wall, [0.69, h, 0.85], [x, 0.09 + h / 2, -0.08])
      box(kit, group, accent, [0.77, 0.12, 0.97], [x, 0.09 + h, -0.08])
      for (const level of [0.38, 0.75, 1.12, 1.49]) {
        if (level + 0.12 > h) break
        box(kit, group, glass, [0.45, 0.19, 0.032], [x, level, 0.363])
      }
    }
  }
  return group
}

function gallerySite(kit: IslandKit, region: number, index: number, state: SiteState, intro: boolean, final: boolean) {
  const group = new THREE.Group()
  const wood = kit.mat(0x765644)
  const stone = kit.mat(state === 'locked' ? 0xc9bfad : 0xede1cd)
  const art = kit.mat(state === 'locked' ? 0xa99d8a : kit.theme.roofs[region])
  const amber = kit.mat(0xeec57b, { emissive: 0xffc45b, emissiveIntensity: state === 'done' ? 0.36 : 0.04 })
  box(kit, group, wood, [1.48, 0.1, 1.08], [0, 0.05, 0], false)

  if (final) {
    kit.at(group, new THREE.CylinderGeometry(0.72, 0.8, 0.15, 14), stone, 0, 0.165, 0)
    kit.at(group, new THREE.CylinderGeometry(0.17, 0.24, 0.61, 10), wood, 0, 0.53, 0)
    kit.at(group, new THREE.CylinderGeometry(0.66, 0.66, 0.13, 16), wood, 0, 0.84, 0)
    for (const x of [-0.67, 0.67]) box(kit, group, art, [0.26, 0.33, 0.3], [x, 0.29, 0.22])
    kit.at(group, new THREE.IcosahedronGeometry(0.25, 0), amber, 0, 1.17, 0)
  } else if (intro || index % 3 === 1) {
    box(kit, group, wood, [1.24, 0.49, 0.63], [0, 0.35, -0.06])
    box(kit, group, stone, [1.33, 0.09, 0.74], [0, 0.61, -0.06])
    const glass = kit.mat(0xa5c4bb, { transparent: true, opacity: 0.23, roughness: 0.28, depthWrite: false })
    box(kit, group, glass, [1.13, 0.53, 0.56], [0, 0.91, -0.06], false)
    const vessel = kit.at(group, new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(0.12, 0.01), new THREE.Vector2(0.17, 0.17),
      new THREE.Vector2(0.082, 0.31), new THREE.Vector2(0.108, 0.34),
    ], 12), art, -0.22, 0.66, -0.07)
    vessel.rotation.y = 0.3
    box(kit, group, amber, [0.24, 0.11, 0.19], [0.24, 0.73, -0.05])
    box(kit, group, state === 'locked' ? stone : amber, [0.3, 0.07, 0.19], [0.44, 0.66, 0.36])
  } else if (index % 3 === 2) {
    for (const x of [-0.57, 0.57]) box(kit, group, wood, [0.08, 1.55, 0.13], [x, 0.87, -0.07])
    box(kit, group, wood, [1.24, 0.9, 0.13], [0, 1.17, -0.02])
    box(kit, group, stone, [1.13, 0.8, 0.048], [0, 1.17, 0.064])
    for (const x of [-0.25, 0.22]) {
      const print = kit.at(group, new THREE.CircleGeometry(0.2, 5), art, x, 1.15, 0.093, false)
      print.rotation.z = x
    }
    box(kit, group, amber, [0.46, 0.075, 0.06], [0, 0.3, 0.41])
  } else {
    kit.at(group, new THREE.CylinderGeometry(0.42, 0.46, 0.44, 10), stone, 0, 0.32, -0.05)
    const sculpture = kit.at(group, new THREE.TorusKnotGeometry(0.29, 0.075, 49, 6), art, 0, 0.99, -0.05)
    sculpture.rotation.set(0.67, 0.26, 0.35)
    box(kit, group, amber, [0.35, 0.075, 0.16], [0.4, 0.15, 0.36])
  }
  return group
}

export function civicSite(kit: IslandKit, region: number, index: number, state: SiteState, intro: boolean, final: boolean) {
  return kit.theme.building === 'city'
    ? citySite(kit, region, index, state, intro, final)
    : gallerySite(kit, region, index, state, intro, final)
}
