import * as THREE from 'three'
import type { IslandKit } from './kit'
import { coastalHeight, type IslandSpot } from './layout'
import type { Point } from './walker'

const SHORE_WATER_Y = -0.09

function flatShape(points: THREE.Vector2[], scale = 1) {
  const shape = new THREE.Shape(points.map(point => new THREE.Vector2(point.x * scale, -point.y * scale)))
  shape.closePath()
  return shape
}

function hull(points: THREE.Vector2[]) {
  const sorted = points.sort((a, b) => a.x - b.x || a.y - b.y)
  const chain = (source: THREE.Vector2[]) => {
    const edge: THREE.Vector2[] = []
    for (const point of source) {
      while (edge.length >= 2) {
        const a = edge[edge.length - 2], b = edge[edge.length - 1]
        const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x)
        if (cross > 0) break
        edge.pop()
      }
      edge.push(point)
    }
    edge.pop()
    return edge
  }
  return [...chain(sorted), ...chain(sorted.reverse())]
}

function shoreBand(points: THREE.Vector2[], inner: number, outer: number, top: number | ((x: number, z: number) => number), bottom: number) {
  const positions: number[] = []
  const colors: number[] = []
  const geometry = new THREE.BufferGeometry()
  const indices: number[] = []
  points.forEach((point, i) => {
    const next = (i + 1) % points.length
    const x = point.x * inner, z = point.y * inner
    const height = typeof top === 'number' ? top : top(x, z)
    positions.push(x, height, z, point.x * outer, bottom, point.y * outer)
    colors.push(1, 1, 1, 0.56, 1, 1, 1, 0)
    indices.push(i * 2, next * 2, i * 2 + 1, next * 2, next * 2 + 1, i * 2 + 1)
  })
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** One landmass per coastal district, with a continuous grass edge and a shelf under the water. */
export function coastalTerrain(kit: IslandKit, spots: IslandSpot[], width: number, region: number, district = false) {
  const group = new THREE.Group()
  const top = spots[0].y
  const cx = spots.reduce((sum, spot) => sum + spot.x, 0) / spots.length
  const cz = spots.reduce((sum, spot) => sum + spot.z, 0) / spots.length
  group.position.set(cx, 0, cz)
  const scaleX = district && region === 3 ? 0.78 : 1
  const scaleZ = district && region === 0 ? 1.16 : 1
  const samples = spots.flatMap((spot, index) => Array.from({ length: 12 }, (_, step) => {
    const angle = step * Math.PI / 6 + index * 0.62
    const radius = width * (1 + 0.12 * Math.sin(step * 2.4 + index))
    return new THREE.Vector2(spot.x - cx + Math.cos(angle) * radius * scaleX, spot.z - cz + Math.sin(angle) * radius * scaleZ)
  }))
  const outline = hull(samples)
  const grass = kit.mat(kit.theme.grass[region])
  const rock = kit.mat([0xa38356, 0x8e8064, 0x8f9c85, 0x8b8e85][region])
  const sand = kit.mat(kit.theme.base)
  const elevation = (x: number, z: number) => district ? coastalHeight(region, x + cx, z + cz) : top
  const surface = new THREE.ShapeGeometry(flatShape(outline))
  surface.rotateX(-Math.PI / 2)
  const positions = surface.attributes.position
  for (let i = 0; i < positions.count; i++) positions.setY(i, elevation(positions.getX(i), positions.getZ(i)))
  surface.computeVertexNormals()
  kit.at(group, surface, grass, 0, 0, 0, false)

  const beach = district && region === 0
  const shore = beach ? 1.22 : 1.055
  kit.at(group, shoreBand(outline, 1, shore, elevation, -0.02), beach ? sand : rock, 0, 0, 0, false)
  kit.at(group, shoreBand(outline, shore, shore + 0.075, -0.02, -0.38), sand, 0, 0, 0, false)
  const waterColor = kit.theme.shallow ?? kit.theme.seaColor
  const water = new THREE.MeshBasicMaterial({ color: waterColor, vertexColors: true, transparent: true, depthWrite: false })
  kit.at(group, shoreBand(outline, shore + 0.033, shore + 0.31, SHORE_WATER_Y, SHORE_WATER_Y), water, 0, 0, 0, false)
  return group
}

export function campLake(kit: IslandKit, group: THREE.Group) {
  const points = Array.from({ length: 40 }, (_, index) => {
    const angle = index * Math.PI * 2 / 40
    const radius = 3.56 + 0.36 * Math.cos(3 * angle + 0.5) + 0.22 * Math.sin(5 * angle)
    return new THREE.Vector2(Math.cos(angle) * radius * 1.05, Math.sin(angle) * radius * 0.92)
  })
  const shore = kit.mat(0xc4aa73)
  const flats = kit.mat(0x9cc9a4)
  kit.at(group, new THREE.ShapeGeometry(flatShape(points, 1.13)), shore, 0, 0.357, 0, false).rotation.x = -Math.PI / 2
  kit.at(group, new THREE.ShapeGeometry(flatShape(points, 1.065)), flats, 0, 0.365, 0, false).rotation.x = -Math.PI / 2
  for (const [x, z, size] of [[1.2, 0.85, 1.7], [0.76, 0.98, 1.1], [-1.7, -0.66, 1.3]]) {
    const lily = kit.model('lily_large', size)
    if (lily) {
      lily.position.set(x, 0.39, z)
      group.add(lily)
    }
  }
  return { y: 0.373, shape: flatShape(points) }
}


/** Cliff faces are clipped to either side of the ravine before the boardwalk spans it. */
export function campBank(kit: IslandKit, group: THREE.Group, spot: IslandSpot, radius: number, middle: number) {
  const points = Array.from({ length: 10 }, (_, index) => {
    const angle = (index + 0.21 * spot.region) * Math.PI / 5
    return new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius)
  })
  const side = Math.sign(spot.x - middle)
  const limit = middle + side * 0.57 - spot.x
  const clipped: THREE.Vector2[] = []
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    const insideA = (a.x - limit) * side >= 0
    const insideB = (b.x - limit) * side >= 0
    if (insideA) clipped.push(a)
    if (insideA !== insideB) clipped.push(a.clone().lerp(b, (limit - a.x) / (b.x - a.x)))
  })
  const turf = kit.mat(kit.theme.grass[spot.region])
  const cliff = kit.mat(0x77776b)
  const seam = kit.mat(0x969178)
  const top = new THREE.ShapeGeometry(flatShape(clipped))
  kit.at(group, top, turf, spot.x, spot.y, spot.z, false).rotation.x = -Math.PI / 2
  kit.at(group, shoreBand(clipped, 1, 1, spot.y, 0.18), cliff, spot.x, 0, spot.z, false)
  kit.at(group, shoreBand(clipped, 1, 1.06, 0.18, -0.52), seam, spot.x, 0, spot.z, false)
}

export function campBridge(kit: IslandKit, group: THREE.Group, start: Point, end: Point) {
  const bridge = new THREE.Group()
  const dx = end.x - start.x, dz = end.z - start.z
  const length = Math.hypot(dx, dz) + 0.36
  bridge.position.set((start.x + end.x) / 2, start.y, (start.z + end.z) / 2)
  bridge.rotation.y = Math.atan2(dx, dz)
  group.add(bridge)
  const plank = new THREE.BoxGeometry(0.99, 0.115, length / 10 - 0.008)
  const wood = kit.mat(0xb38250), light = kit.mat(0xc29562), beam = kit.mat(0x79573e)
  kit.at(bridge, new THREE.BoxGeometry(0.86, 0.035, length), beam, 0, -0.04, 0)
  for (let i = 0; i < 10; i++) {
    kit.at(bridge, plank, i % 3 === 0 ? light : wood, 0, -0.057, ((i + 0.5) / 10 - 0.5) * length)
  }
  for (const x of [-0.48, 0.48]) {
    kit.at(bridge, new THREE.BoxGeometry(0.075, 0.08, length), wood, x, 0.62, 0)
    kit.at(bridge, new THREE.BoxGeometry(0.08, 0.12, length), beam, x, -0.14, 0)
    for (const fraction of [-0.46, 0, 0.46]) {
      kit.at(bridge, new THREE.BoxGeometry(0.078, 0.77, 0.078), beam, x, 0.28, fraction * length)
    }
  }
}

export function campLookout(kit: IslandKit, group: THREE.Group, peak: IslandSpot) {
  const angle = Math.atan2(peak.z, peak.x)
  const platform = new THREE.Group()
  platform.position.set(peak.x + Math.cos(angle) * 1.28, peak.y, peak.z + Math.sin(angle) * 1.28)
  platform.rotation.y = -angle + Math.PI / 2
  group.add(platform)
  const rock = kit.mat(0x8b8573), pine = kit.mat(0xbd8f5d), beam = kit.mat(0x654e3d)
  kit.at(platform, new THREE.CylinderGeometry(0.86, 1.22, 1.48, 6), rock, 0, -0.79, 0, false)
  kit.at(platform, new THREE.BoxGeometry(1.73, 0.16, 0.99), pine, 0, 0.015, 0)
  const post = new THREE.BoxGeometry(0.095, 0.64, 0.095)
  for (const x of [-0.76, 0, 0.76]) {
    kit.at(platform, post, beam, x, 0.36, 0.43)
  }
  kit.at(platform, new THREE.BoxGeometry(1.64, 0.09, 0.08), pine, 0, 0.64, 0.43)
  const brass = kit.mat(0xc5a257)
  const scope = kit.at(platform, new THREE.CylinderGeometry(0.09, 0.11, 0.44, 9), brass, 0.38, 0.88, 0.22)
  scope.rotation.x = 1.23
  kit.at(platform, new THREE.CylinderGeometry(0.035, 0.044, 0.36, 8), beam, 0.38, 0.61, 0.22)
}
/** A narrow surface following the same grade as its two lesson sites. */
export function trailSurface(a: Point, b: Point, width: number) {
  const dx = b.x - a.x, dz = b.z - a.z
  const half = width / (2 * Math.hypot(dx, dz))
  const x = dz * half, z = -dx * half
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    a.x - x, a.y + 0.019, a.z - z,
    b.x - x, b.y + 0.019, b.z - z,
    a.x + x, a.y + 0.019, a.z + z,
    b.x + x, b.y + 0.019, b.z + z,
  ], 3))
  geometry.setIndex([0, 1, 2, 1, 3, 2])
  geometry.computeVertexNormals()
  return geometry
}
