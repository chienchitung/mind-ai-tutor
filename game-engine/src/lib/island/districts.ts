import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { IslandKit } from './kit'
import type { IslandSpot } from './layout'
import { HEX_STAGE_RADIUS } from './walker'

type Point2 = readonly [number, number]

function levelOutline(halfWidth: number, halfDepth: number, corner: number): Point2[] {
  return [
    [-halfWidth + corner, -halfDepth], [halfWidth - corner, -halfDepth],
    [halfWidth, -halfDepth + corner], [halfWidth, halfDepth - corner],
    [halfWidth - corner, halfDepth], [-halfWidth + corner, halfDepth],
    [-halfWidth, halfDepth - corner], [-halfWidth, -halfDepth + corner],
  ]
}

function slab(kit: IslandKit, group: THREE.Group, contour: Point2[], material: THREE.Material,
  x: number, level: number, z: number, depth: number, scale = 1) {
  const shape = new THREE.Shape(contour.map(([x, z]) => new THREE.Vector2(x * scale, -z * scale)))
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
  const mesh = kit.at(group, geometry, material, x, level - depth, z, false)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

function openRing(inner: number, outer: number): Point2[] {
  // This opening lies between the district's last and first stop, outside the walking route.
  const angles = Array.from({ length: 29 }, (_, i) => 2.04 + i * (Math.PI * 2 - 0.72) / 28)
  const arc = (radius: number) => angles.map(angle => [Math.cos(angle) * radius, Math.sin(angle) * radius] as const)
  return [...arc(outer), ...arc(inner).reverse()]
}

export function archiveDistrict(kit: IslandKit, region: number) {
  const ground = new THREE.Group()
  const paving = kit.mat(kit.theme.grass[region])
  const stone = kit.mat(kit.theme.base)
  const edge = kit.mat(0x8d716e)
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) =>
    kit.at(ground, geometry, material, x, y, z, false)
  let outline: Point2[]
  if (region === 0) {
    outline = levelOutline(4.65, 3.93, 0.74)
    slab(kit, ground, outline, stone, 0, -0.46, 0, 0.42, 0.9)
    slab(kit, ground, outline, edge, 0, -0.15, 0, 0.33)
    slab(kit, ground, outline, paving, 0, 0, 0, 0.16, 0.98)
    for (let step = 0; step < 3; step++) {
      add(new THREE.BoxGeometry(2.62 - step * 0.25, 0.12, 0.43), paving, 0, -0.07 - step * 0.11, 3.93 + step * 0.39)
    }
  } else if (region === 1) {
    outline = levelOutline(3.95, 3.88, 0.73)
    slab(kit, ground, outline, edge, 0, -0.31, 0, 0.33, 0.93)
    slab(kit, ground, outline, paving, 0, 0, 0, 0.32)
    const basalt = kit.mat(0x766682)
    const main = add(new THREE.CylinderGeometry(3.47, 0.94, 3.45, 7), basalt, 0, -2.01, 0)
    main.rotation.y = 0.24
    const buttress = new THREE.CylinderGeometry(0.7, 0.21, 2.42, 6)
    for (const [x, y, z] of [[-2.2, -1.24, 0.8], [1.6, -1.37, 1.78], [2.1, -1.1, -1.65]]) {
      add(buttress, edge, x, y, z).rotation.z = x < 0 ? -0.28 : 0.28
    }
    const crystal = kit.mat(0xa38bd4, { emissive: 0x8362b7, emissiveIntensity: 0.43 })
    const shard = new THREE.OctahedronGeometry(0.19, 0)
    for (const [x, y, z] of [[1.85, -1.41, 1.98], [1.47, -1.87, 1.65], [1.19, -2.33, 1.31]]) {
      const vein = add(shard, crystal, x, y, z)
      vein.scale.y = 2
      vein.rotation.z = -0.32
    }
  } else if (region === 2) {
    outline = openRing(1.24, 4.28)
    slab(kit, ground, outline, stone, 0, -0.27, 0, 0.65)
    slab(kit, ground, outline, paving, 0, 0, 0, 0.29)
    const brass = kit.mat(0xcf9d59, { emissive: 0x946739, emissiveIntensity: 0.25 })
    slab(kit, ground, openRing(4.06, 4.13), brass, 0, 0.009, 0, 0.02)
    add(new THREE.CylinderGeometry(1.14, 0.58, 1.8, 10), stone, 0, -0.91, 0)
    add(new THREE.CylinderGeometry(1.22, 1.11, 0.15, 12), edge, 0, -0.075, 0)
  } else {
    outline = [[-3.62, -4.17], [3.34, -4.17], [4.55, -2.25], [4.65, 2.95], [2.55, 4.25], [-2.75, 4.25], [-4.63, 2.64], [-4.51, -2.48]]
    slab(kit, ground, outline, stone, 0, -0.58, 0, 1.22, 0.76)
    slab(kit, ground, outline, edge, 0, -0.23, 0, 0.38, 0.89)
    slab(kit, ground, outline, paving, 0, 0, 0, 0.24)
    for (let step = 0; step < 4; step++) {
      add(new THREE.BoxGeometry(3.2 - step * 0.38, 0.14, 0.42), edge, 0, -0.08 - step * 0.14, 4.27 + step * 0.34)
    }
  }
  return { ground, outline }
}

export function toyWorkshop(kit: IslandKit, region: number) {
  const group = new THREE.Group()
  const shell = kit.mat(0xf2eeee, { roughness: 0.43 })
  const purple = kit.mat(0x6547b7, { roughness: 0.42 })
  const gold = kit.mat(0xf6bb4a, { roughness: 0.43 })
  const pink = kit.mat(0xdd4c77, { roughness: 0.45 })
  const teal = kit.mat(0x32c8d3, { roughness: 0.43 })
  const rubber = kit.mat(0x272539, { roughness: 0.8 })
  const block = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) =>
    kit.at(group, new RoundedBoxGeometry(w, h, d, 1, 0.06), material, x, y, z)
  if (region === 0) {
    const pieces = [[-1.35, 0.34, teal], [-0.78, 0.24, pink], [-0.2, 0.39, purple], [0.46, 0.25, gold], [1.13, 0.44, teal]] as const
    for (const [x, height, color] of pieces) {
      block(0.47, height, 0.49, color, x, height / 2, 0).rotation.y = x * 0.38
      kit.at(group, new THREE.CylinderGeometry(0.105, 0.112, 0.09, 10), color, x, height + 0.04, 0)
    }
  } else if (region === 1) {
    block(2.37, 0.19, 0.68, shell, 0, 0.095, 0.03)
    block(2.37, 0.66, 0.13, purple, 0, 0.48, -0.27)
    for (const [x, tint] of [[-0.8, teal], [0, gold], [0.8, pink]] as const) {
      block(0.56, 0.36, 0.44, tint, x, 0.37, 0.075)
      block(0.26, 0.074, 0.028, shell, x, 0.4, 0.307)
    }
  } else {
    // The same toy chassis grows from an exposed frame into a complete rover.
    block(2.14, 0.32, 0.94, purple, 0, 0.52, 0)
    const tire = new THREE.CylinderGeometry(0.31, 0.32, 0.26, 12)
    const hub = new THREE.CylinderGeometry(0.142, 0.142, 0.028, 10)
    for (const x of [-0.73, 0.73]) {
      for (const z of [-0.51, 0.51]) {
        kit.at(group, tire, rubber, x, 0.33, z).rotation.x = Math.PI / 2
        kit.at(group, hub, shell, x, 0.33, z + Math.sign(z) * 0.14).rotation.x = Math.PI / 2
      }
    }
    if (region === 2) {
      for (const x of [-0.65, 0.02, 0.68]) block(0.23, 0.16, 0.75, shell, x, 0.73, 0)
      block(0.8, 0.31, 0.6, teal, -0.38, 0.93, 0)
    } else {
      block(1.97, 0.42, 0.84, gold, 0, 0.85, 0)
      block(0.99, 0.45, 0.72, teal, -0.11, 1.24, 0)
      block(0.58, 0.19, 0.029, purple, -0.11, 1.26, 0.368)
      block(0.18, 0.18, 0.66, pink, 0.83, 1.06, 0)
      block(0.055, 0.31, 0.055, shell, -0.45, 1.58, -0.18)
      kit.at(group, new THREE.SphereGeometry(0.095, 8, 5), pink, -0.45, 1.78, -0.18)
    }
  }
  return group
}

export function arcadeMachine(kit: IslandKit, region: number, variant: number) {
  const group = new THREE.Group()
  const { theme } = kit
  const tint = theme.roofs[region]
  const frame = kit.mat(theme.wall)
  const border = kit.mat(tint, { emissive: tint, emissiveIntensity: 0.18 })
  const screen = kit.mat(0x7cc8f8, { emissive: 0x3f91cf, emissiveIntensity: 0.52 })
  const box = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) =>
    kit.at(group, new THREE.BoxGeometry(w, h, d), material, x, y, z)
  if (region === 0) {
    box(0.73, 0.13, 0.69, border, 0, 0.065, 0.02)
    box(0.66, 0.96, 0.56, frame, 0, 0.57, -0.03)
    box(0.71, 0.5, 0.51, frame, 0, 1.16, -0.09).rotation.x = -0.13
    box(0.53, 0.32, 0.034, screen, 0, 1.16, 0.171).rotation.x = -0.13
    box(0.7, 0.12, 0.61, border, 0, 1.465, -0.08)
    box(0.65, 0.11, 0.45, border, 0, 0.83, 0.22)
    kit.at(group, new THREE.CylinderGeometry(0.026, 0.03, 0.11, 8), frame, -0.12, 0.925, 0.32)
    kit.at(group, new THREE.SphereGeometry(0.052, 8, 5), border, -0.12, 0.98, 0.32)
  } else if (region === 1) {
    box(1.28, 0.12, 0.9, border, 0, 0.06, 0)
    box(0.62, 0.36 + variant * 0.14, 0.54, frame, 0, 0.25 + variant * 0.07, 0)
    box(0.42, 0.06, 0.33, screen, 0, 0.46 + variant * 0.14, 0)
    for (const x of [-0.33, 0, 0.33]) {
      for (const z of [-0.32, 0.32]) box(0.13, 0.037, 0.15, screen, x, 0.132, z)
    }
  } else {
    box(1.08, 0.17, 0.75, frame, 0, 0.085, 0)
    const columnHeight = region === 2 ? 0.9 + 0.22 * variant : 0.76
    for (const x of [-0.33, 0.33]) {
      box(0.26, columnHeight, 0.39, frame, x, 0.17 + columnHeight / 2, -0.03)
      box(0.17, columnHeight * 0.64, 0.032, border, x, 0.22 + columnHeight / 2, 0.182)
    }
    box(0.96, 0.15, 0.42, border, 0, columnHeight + 0.22, -0.03)
    const core = kit.glowMesh(new THREE.OctahedronGeometry(0.17, 0), tint)
    core.position.y = (columnHeight + 0.2) / 2
    core.userData.spinY = 0.025
    group.add(core)
  }
  return group
}

export function arcadeArena(kit: IslandKit, spots: IslandSpot[]) {
  const group = new THREE.Group()
  const ys = spots.map(p => p.y), xs = spots.map(p => p.x), zs = spots.map(p => p.z)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs)
  const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2, top = Math.min(...ys)
  const halfWidth = (maxX - minX) / 2 + HEX_STAGE_RADIUS + 0.4
  const halfDepth = (maxZ - minZ) / 2 + HEX_STAGE_RADIUS + 0.4
  const contour = levelOutline(halfWidth, halfDepth, 1.02)
  const trim = kit.mat(0xc366ac, { emissive: 0x9e438a, emissiveIntensity: 0.45 })
  const dark = kit.mat(0x38294c, { metalness: 0.18 })
  slab(kit, group, contour, kit.mat(kit.theme.base), x, top - 0.18, z, 0.51)
  slab(kit, group, contour, trim, x, top - 0.105, z, 0.095, 0.995)
  slab(kit, group, contour, dark, x, top - 0.018, z, 0.09, 0.955)
  const column = new THREE.BoxGeometry(0.26, 1.42, 0.29)
  const lamp = new THREE.BoxGeometry(0.31, 0.09, 0.32)
  for (const side of [-1, 1]) {
    const columnX = x + side * (halfWidth - 0.47)
    kit.at(group, column, dark, columnX, top + 0.67, z - halfDepth + 1.22)
    kit.at(group, lamp, trim, columnX, top + 1.44, z - halfDepth + 1.22)
  }
  return group
}

export function circuitBridge(kit: IslandKit, stage: THREE.Group, a: IslandSpot, b: IslandSpot) {
  const link = new THREE.Group()
  link.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  const along = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z)
  const length = along.length()
  along.normalize()
  const right = new THREE.Vector3(along.z, 0, -along.x).normalize()
  const up = new THREE.Vector3().crossVectors(along, right)
  link.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, along))
  stage.add(link)
  const board = kit.mat(0x24394f)
  const traceColor = a.region === 1 ? 0x5299bb : 0x9e65b3
  const trace = kit.mat(traceColor, { emissive: traceColor, emissiveIntensity: 0.31 })
  kit.at(link, new THREE.BoxGeometry(0.68, 0.12, length), board, 0, -0.084, 0, false)
  const wire = new THREE.BoxGeometry(0.045, 0.024, length - 0.18)
  for (const x of [-0.23, 0.23]) kit.at(link, wire, trace, x, -0.021, 0, false)
}
