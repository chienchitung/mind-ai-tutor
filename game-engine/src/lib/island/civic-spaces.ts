import * as THREE from 'three'
import type { IslandKit } from './kit'
import { AISLE_OFFSET, FLOOR_DEPTH, FLOOR_WIDTH, type IslandSpot } from './layout'

type FloorLayout = keyof typeof FLOOR_DEPTH
type SiteState = 'done' | 'current' | 'locked'

function box(kit: IslandKit, group: THREE.Group, material: THREE.Material, size: [number, number, number], at: [number, number, number], shadow = true) {
  return kit.at(group, new THREE.BoxGeometry(...size), material, ...at, shadow)
}

function streetTree(kit: IslandKit, group: THREE.Group, x: number, y: number, z: number, foliage: number) {
  kit.at(group, new THREE.CylinderGeometry(0.075, 0.095, 0.8, 6), kit.mat(0x75614c), x, y + 0.4, z)
  const crown = kit.at(group, new THREE.IcosahedronGeometry(0.55, 1), kit.mat(foliage), x, y + 0.98, z)
  crown.scale.y = 1.12
  kit.at(group, new THREE.IcosahedronGeometry(0.3, 1), kit.mat(0x83ae61), x - 0.28, y + 1.02, z + 0.13)
}

function shuttle(kit: IslandKit, group: THREE.Group, x: number, y: number, z: number) {
  const blue = kit.mat(0x139bd0)
  const window = kit.mat(0x1a4058, { roughness: 0.25 })
  const rubber = kit.mat(0x202d37)
  box(kit, group, blue, [1.54, 0.49, 0.68], [x, y + 0.35, z])
  box(kit, group, kit.mat(0xf5f9fe), [1.35, 0.1, 0.59], [x - 0.06, y + 0.63, z])
  box(kit, group, window, [0.045, 0.24, 0.53], [x + 0.78, y + 0.45, z])
  for (const side of [-1, 1]) {
    for (const dx of [-0.49, -0.1, 0.3]) {
      box(kit, group, window, [0.31, 0.2, 0.024], [x + dx, y + 0.46, z + side * 0.348], false)
    }
    for (const dx of [-0.5, 0.53]) {
      const wheel = kit.at(group, new THREE.CylinderGeometry(0.13, 0.13, 0.09, 10), rubber, x + dx, y + 0.15, z + side * 0.32)
      wheel.rotation.x = Math.PI / 2
    }
  }
}

function streetscape(kit: IslandKit, group: THREE.Group, spot: IslandSpot) {
  const { y, z, region } = spot
  const road = kit.mat(0x364858)
  const curb = kit.mat(0xf0f8fa)
  const paint = kit.mat(0xf4fbff)
  const tactile = kit.mat(0xe6af43)
  const park = kit.mat(0x8bb772)
  const lane = z + AISLE_OFFSET
  box(kit, group, road, [17.9, 0.017, 1.82], [0, y + 0.009, lane], false)
  for (const side of [-1, 1]) {
    box(kit, group, road, [1.38, 0.017, FLOOR_DEPTH.streets], [side * 7.65, y + 0.009, z + 0.45], false)
    box(kit, group, curb, [14.05, 0.024, 0.12], [0, y + 0.015, lane + side * 0.99], false)
    for (let mark = 0; mark < 4; mark++) {
      box(kit, group, paint, [0.124, 0.008, 1.12], [side * (6.36 + mark * 0.25), y + 0.026, lane], false)
    }
    box(kit, group, tactile, [0.58, 0.017, 0.14], [side * 6.76, y + 0.027, lane + 0.96], false)
  }
  for (const x of [-4.8, -2.4, 0, 2.4, 4.8]) box(kit, group, paint, [0.62, 0.008, 0.035], [x, y + 0.025, lane - 0.63], false)

  const structure = kit.mat(0x30546a)
  const lantern = kit.mat(0xecf9ff, { emissive: 0xb6e9ff, emissiveIntensity: 0.15 })
  for (const x of [-5, 0, 5]) {
    const lampZ = lane + 1.29
    kit.at(group, new THREE.CylinderGeometry(0.032, 0.047, 0.83, 6), structure, x, y + 0.415, lampZ)
    box(kit, group, lantern, [0.24, 0.06, 0.18], [x - 0.08, y + 0.84, lampZ])
    if (x !== 0) {
      box(kit, group, park, [1.25, 0.044, 0.83], [x + 0.8, y + 0.023, z + 2.88], false)
      streetTree(kit, group, x + 0.8, y, z + 2.9, region === 2 ? 0x428958 : 0x589754)
    }
  }
  if (region === 0) shuttle(kit, group, 2.34, y, lane + 1.37)

  const concrete = kit.mat(0xd2e6ed)
  const glass = kit.mat(kit.theme.roofs[region], { roughness: 0.34, metalness: 0.13 })
  const shade = kit.mat(0x30536c)
  for (const [x, w, h] of [[-4.7, 1.64, 1.68], [-2.5, 1.3, 2.69], [2.44, 1.64, 2.24], [4.68, 1.73, 1.36]]) {
    if (region === 2 && x > 0) {
      box(kit, group, park, [w + 0.32, 0.048, 1.48], [x, y + 0.024, z - 1.54], false)
      streetTree(kit, group, x, y, z - 1.54, x > 4 ? 0x8db757 : 0x579354)
      continue
    }
    box(kit, group, glass, [w, h, 1.16], [x, y + h / 2, z - 1.64])
    box(kit, group, concrete, [w + 0.1, 0.095, 1.27], [x, y + h, z - 1.64])
    for (const level of [0.33, 0.82, 1.31, 1.8, 2.29]) {
      if (level > h - 0.14) break
      box(kit, group, concrete, [w + 0.032, 0.062, 1.19], [x, y + level, z - 1.64], false)
    }
    for (const dx of [-0.37, 0.37]) box(kit, group, shade, [0.056, h, 0.024], [x + dx, y + h / 2, z - 1.052], false)
    if (x > 0 || region === 3) {
      box(kit, group, park, [w * 0.65, 0.095, 0.81], [x - 0.06, y + h + 0.087, z - 1.64])
    }
  }
}

function exhibitArch(kit: IslandKit, group: THREE.Group, stone: THREE.Material, x: number, y: number, z: number) {
  const opening = new THREE.Shape()
  opening.absarc(0, 0, 0.83, 0, Math.PI, false)
  opening.lineTo(-0.63, 0)
  opening.absarc(0, 0, 0.63, Math.PI, 0, true)
  opening.closePath()
  kit.at(group, new THREE.ExtrudeGeometry(opening, { depth: 0.28, bevelEnabled: false, curveSegments: 8 }), stone, x, y + 1.27, z - 0.14)
  for (const side of [-1, 1]) {
    box(kit, group, stone, [0.2, 1.28, 0.28], [x + side * 0.73, y + 0.64, z])
    box(kit, group, stone, [0.29, 0.11, 0.37], [x + side * 0.73, y + 0.055, z])
    box(kit, group, stone, [0.25, 0.09, 0.32], [x + side * 0.73, y + 1.24, z])
  }
}

function galleryInterior(kit: IslandKit, group: THREE.Group, spot: IslandSpot) {
  const { y, z, region } = spot
  const plaster = kit.mat(kit.theme.wall)
  const trim = kit.mat(0x674134)
  const brass = kit.mat(0xe3b679, { roughness: 0.42, metalness: 0.18 })
  const lamp = kit.mat(0xffe1a1, { emissive: 0xffba68, emissiveIntensity: 0.65 })
  const carpet = kit.mat(kit.theme.roofs[region])
  // Each cutaway room has a picture wall and arched openings connecting the edge aisles.
  box(kit, group, carpet, [13.53, 1.83, 0.23], [0, y + 0.915, z - 1.64])
  box(kit, group, plaster, [13.58, 0.12, 0.31], [0, y + 1.84, z - 1.64])
  box(kit, group, brass, [13.62, 0.039, 0.28], [0, y + 1.66, z - 1.62], false)
  box(kit, group, trim, [13.56, 0.13, 0.26], [0, y + 0.065, z - 1.62], false)
  box(kit, group, carpet, [14.08, 0.018, 1.24], [0, y + 0.009, z + AISLE_OFFSET], false)
  for (const side of [-1, 1]) {
    box(kit, group, brass, [13.92, 0.02, 0.042], [0, y + 0.012, z + AISLE_OFFSET + side * 0.51], false)
    box(kit, group, carpet, [0.34, 1.09, 3.05], [side * 8.86, y + 0.55, z + 0.15])
    box(kit, group, plaster, [0.4, 0.12, 3.13], [side * 8.86, y + 1.06, z + 0.15])
    exhibitArch(kit, group, plaster, side * 7.65, y, z - 1.64)
  }

  const color = kit.theme.roofs[region]
  const panels = [0xb86548, 0xc2a16b, 0x5a8f81, color]
  const linen = kit.mat(0xffebcb)
  const panelPositions = [-4.8, -1.58, 1.58, 4.8]
  for (let i = 0; i < panelPositions.length; i++) {
    const x = panelPositions[i]
    const width = i % 2 ? 1.23 : 0.95
    box(kit, group, brass, [width + 0.095, 0.84, 0.064], [x, y + 1.08, z - 1.49])
    box(kit, group, linen, [width, 0.74, 0.035], [x, y + 1.08, z - 1.448], false)
    const pictureLamp = kit.at(group, new THREE.CylinderGeometry(0.044, 0.044, 0.41, 8), lamp, x, y + 1.56, z - 1.36)
    pictureLamp.rotation.z = Math.PI / 2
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

function roundedGalleryFloor(kit: IslandKit, group: THREE.Group, material: THREE.Material, y: number, z: number, depth: number, thickness: number) {
  const width = FLOOR_WIDTH / 2, halfDepth = depth / 2, radius = 0.82
  const outline = new THREE.Shape()
  outline.moveTo(-width + radius, -halfDepth)
  outline.lineTo(width - radius, -halfDepth)
  outline.quadraticCurveTo(width, -halfDepth, width, -halfDepth + radius)
  outline.lineTo(width, halfDepth - radius)
  outline.quadraticCurveTo(width, halfDepth, width - radius, halfDepth)
  outline.lineTo(-width + radius, halfDepth)
  outline.quadraticCurveTo(-width, halfDepth, -width, halfDepth - radius)
  outline.lineTo(-width, -halfDepth + radius)
  outline.quadraticCurveTo(-width, -halfDepth, -width + radius, -halfDepth)
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false, curveSegments: 5 })
  kit.at(group, geometry, material, 0, y - thickness, z, false).rotation.x = -Math.PI / 2
}

export function civicFloor(kit: IslandKit, group: THREE.Group, layout: FloorLayout, spot: IslandSpot) {
  const centerZ = spot.z + 0.45
  const depth = FLOOR_DEPTH[layout]
  const color = kit.theme.grass[spot.region]
  const surface = kit.mat(color)
  const foundation = kit.mat(kit.theme.base)
  if (layout === 'streets') {
    box(kit, group, foundation, [FLOOR_WIDTH, 0.45, depth], [0, spot.y - 0.365, centerZ], false)
    box(kit, group, surface, [FLOOR_WIDTH, 0.14, depth], [0, spot.y - 0.07, centerZ], false)
    streetscape(kit, group, spot)
  } else {
    roundedGalleryFloor(kit, group, foundation, spot.y - 0.18, centerZ, depth, 0.41)
    roundedGalleryFloor(kit, group, kit.mat(0xbf8a58), spot.y - 0.12, centerZ, depth, 0.06)
    roundedGalleryFloor(kit, group, surface, spot.y, centerZ, depth, 0.12)
    galleryInterior(kit, group, spot)
  }
  return [-FLOOR_WIDTH / 2, FLOOR_WIDTH / 2].flatMap(x => [-1, 1].map(side => ({
    x, y: spot.y - 0.56, z: centerZ + side * depth / 2,
  })))
}

function citySite(kit: IslandKit, region: number, index: number, state: SiteState, intro: boolean, final: boolean) {
  const group = new THREE.Group()
  const muted = state === 'locked'
  const accent = kit.mat(muted ? 0x879eac : kit.theme.roofs[region])
  const concrete = kit.mat(muted ? 0xc5d4dc : kit.theme.wall)
  const trim = kit.mat(0x2e4b5f)
  const glazed = kit.mat(muted ? 0x64818f : 0x2da1b8, {
    roughness: 0.29, metalness: 0.1, emissive: 0x77e1ec, emissiveIntensity: state === 'done' ? 0.19 : 0,
  })
  const light = kit.mat(0xffd78c, { emissive: 0xffd099, emissiveIntensity: muted ? 0 : 0.3 })
  box(kit, group, concrete, [2.05, 0.09, 1.5], [0, 0.045, 0], false)

  if (intro || (!final && index % 4 === 1)) {
    // Open transit shelter and a self-service map totem.
    box(kit, group, glazed, [1.38, 0.74, 0.08], [-0.23, 0.53, -0.46])
    for (const x of [-0.9, 0.44]) box(kit, group, trim, [0.085, 0.85, 0.085], [x, 0.51, 0.29])
    box(kit, group, accent, [1.51, 0.12, 1.03], [-0.23, 0.98, -0.03])
    box(kit, group, concrete, [1.56, 0.05, 1.08], [-0.23, 1.06, -0.03])
    box(kit, group, trim, [0.96, 0.16, 0.25], [-0.23, 0.31, -0.26])
    box(kit, group, accent, [0.26, 1.1, 0.18], [0.77, 0.64, 0.09])
    box(kit, group, light, [0.15, 0.31, 0.027], [0.77, 0.84, 0.19], false)
  } else if (!final && index % 4 === 3) {
    const water = kit.mat(0x4ec9e5, { roughness: 0.23, metalness: 0.08 })
    kit.at(group, new THREE.CylinderGeometry(0.59, 0.65, 0.18, 20), concrete, 0.14, 0.16, 0.12)
    kit.at(group, new THREE.CylinderGeometry(0.53, 0.53, 0.035, 20), water, 0.14, 0.26, 0.12, false)
    kit.at(group, new THREE.CylinderGeometry(0.035, 0.07, 0.47, 12), water, 0.14, 0.5, 0.12)
    streetTree(kit, group, -0.59, 0.09, -0.35, muted ? 0x9fae90 : 0x5c9a56)
  } else {
    const height = final ? 1.81 : 1.21
    box(kit, group, glazed, [1.66, height, 1.05], [0, 0.09 + height / 2, -0.1])
    box(kit, group, concrete, [1.79, 0.15, 1.18], [0, 0.1 + height, -0.1])
    box(kit, group, concrete, [1.74, 0.095, 1.11], [0, height * 0.55, -0.1])
    for (const x of [-0.52, 0, 0.52]) box(kit, group, trim, [0.046, height, 0.035], [x, height / 2 + 0.09, 0.435], false)
    box(kit, group, accent, [0.75, 0.075, 0.39], [0, 0.69, 0.59])
    box(kit, group, light, [0.48, 0.05, 0.035], [0, 0.67, 0.788], false)
    box(kit, group, kit.mat(muted ? 0x9fae91 : 0x6baa68), [1.19, 0.1, 0.7], [-0.06, height + 0.215, -0.15])
    if (final) {
      box(kit, group, accent, [0.32, 2.73, 0.48], [0.86, 1.455, -0.25])
      box(kit, group, concrete, [0.34, 0.09, 0.51], [0.86, 2.86, -0.25])
      const clock = kit.at(group, new THREE.CylinderGeometry(0.128, 0.128, 0.03, 18), concrete, 0.86, 2.45, 0.006)
      clock.rotation.x = Math.PI / 2
      box(kit, group, trim, [0.015, 0.11, 0.012], [0.86, 2.485, 0.027], false)
      box(kit, group, trim, [0.075, 0.015, 0.012], [0.831, 2.445, 0.027], false)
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
