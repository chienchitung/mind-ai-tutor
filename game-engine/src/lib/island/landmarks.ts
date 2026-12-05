import * as THREE from 'three'
import type { IslandKit } from './kit'

const HULLS = [
  [4.25, 4.2, 0.82],
  [4.85, 3.85, 0.74],
  [4.2, 4.2, 0.91],
  [4.15, 4.6, 0.72],
] as const

function deckShape(width: number, length: number, corner: number) {
  const x = width * corner, z = length * corner
  const shape = new THREE.Shape()
  shape.setFromPoints([
    new THREE.Vector2(-x, -length), new THREE.Vector2(x, -length),
    new THREE.Vector2(width, -z), new THREE.Vector2(width, z),
    new THREE.Vector2(x, length), new THREE.Vector2(-x, length),
    new THREE.Vector2(-width, z), new THREE.Vector2(-width, -z),
  ])
  shape.closePath()
  return shape
}

export function stationModule(kit: IslandKit, x: number, y: number, z: number, region: number) {
  const station = new THREE.Group()
  station.position.set(x, y, z)
  const [width, length, corner] = HULLS[region]
  const color = kit.theme.roofs[region]
  const alloy = kit.mat(0x617e9a, { roughness: 0.52, metalness: 0.25 })
  const hull = kit.mat(0x273e5a, { roughness: 0.62, metalness: 0.17 })
  const trim = kit.mat(color, { emissive: color, emissiveIntensity: 0.14 })
  const deckColor = kit.theme.grass[region]
  const deck = kit.mat(deckColor, { roughness: 0.66 })
  const deckBorder = kit.mat(new THREE.Color(deckColor).multiplyScalar(0.64).getHex())
  const plate = (scale: number, start: number, depth: number, material: THREE.Material) => {
    const geometry = new THREE.ExtrudeGeometry(deckShape(width * scale, length * scale, corner), { depth, bevelEnabled: false })
    kit.at(station, geometry, material, 0, start, 0, false).rotation.x = -Math.PI / 2
  }
  plate(0.89, -1.24, 0.45, alloy)
  plate(1, -0.82, 0.69, hull)
  plate(1.012, -0.19, 0.09, trim)
  plate(0.97, -0.13, 0.13, deckBorder)
  plate(0.89, -0.02, 0.026, deck)

  const paint = kit.mat(0xd7e2e4)
  const dash = new THREE.BoxGeometry(0.085, 0.011, 0.36)
  for (const side of [-1, 1]) {
    for (const offset of [-0.39, 0, 0.39]) {
      kit.at(station, dash, paint, side * width * 0.84, 0.013, offset * length, false)
    }
  }
  const caution = kit.mat(region === 3 ? 0xf2be6d : color)
  const stripe = new THREE.BoxGeometry(0.095, 0.013, 0.23)
  for (const offset of [-0.41, -0.14, 0.14, 0.41]) {
    kit.at(station, stripe, caution, offset, 0.013, length * 0.84, false).rotation.y = -Math.PI / 5
  }

  const frame = new THREE.BoxGeometry(0.7, 0.31, 0.15)
  const pane = new THREE.BoxGeometry(0.54, 0.12, 0.04)
  const glass = kit.mat(0x81d9f4, { emissive: 0x3299c5, emissiveIntensity: 0.55 })
  for (const side of [-1, 1]) {
    for (const offset of [-0.54, -0.18, 0.18, 0.54]) {
      kit.at(station, frame, alloy, offset * width, -0.49, side * length, false)
      kit.at(station, pane, glass, offset * width, -0.49, side * (length + 0.084), false)
    }
  }

  // The strut sits below the deck so it reads as part of the station's structure.
  const distance = Math.hypot(x, z)
  const girder = kit.at(station, new THREE.BoxGeometry(0.66, 0.54, distance - 1.1), hull,
    -x * 0.5, -1.05, -z * 0.5, false)
  girder.rotation.y = Math.atan2(x, z)
  const conduit = kit.mat(0x5986a4, { emissive: 0x3c6882, emissiveIntensity: 0.25 })
  const power = kit.at(station, new THREE.BoxGeometry(0.17, 0.06, distance - 1.25), conduit,
    girder.position.x, -0.75, girder.position.z, false)
  power.rotation.y = girder.rotation.y

  station.add(stationLandmark(kit, region))
  const anchors = deckShape(width, length, corner).getPoints().map(point => ({
    x: x + point.x, y: y - 1.24, z: z - point.y,
  }))
  return { module: station, anchors }
}

function stationLandmark(kit: IslandKit, region: number) {
  const group = new THREE.Group()
  const frame = kit.mat(0xe5eaf0, { roughness: 0.4, metalness: 0.15 })
  const dark = kit.mat(0x344959)
  const accent = kit.theme.roofs[region]
  const trim = kit.mat(accent, { emissive: accent, emissiveIntensity: 0.18 })
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) =>
    kit.at(group, geometry, material, x, y, z)
  if (region === 0) {
    add(new THREE.CylinderGeometry(1.17, 1.24, 0.16, 12), dark, 0, 0.08, 0)
    add(new THREE.RingGeometry(0.9, 1.04, 12), trim, 0, 0.166, 0).rotation.x = -Math.PI / 2
    add(new THREE.BoxGeometry(0.65, 0.06, 0.14), frame, 0, 0.18, 0)
    for (const x of [-0.27, 0.27]) add(new THREE.BoxGeometry(0.12, 0.06, 0.66), frame, x, 0.18, 0)
  } else if (region === 1) {
    add(new THREE.BoxGeometry(2.65, 0.76, 1.16), frame, 0, 0.45, 0)
    add(new THREE.BoxGeometry(2.8, 0.17, 1.24), dark, 0, 0.13, 0)
    add(new THREE.BoxGeometry(2.38, 0.16, 0.99), dark, 0, 0.91, 0)
    const bay = new THREE.BoxGeometry(0.24, 0.3, 0.04)
    for (const x of [-0.89, -0.45, 0, 0.45, 0.89]) add(bay, trim, x, 0.48, 0.595)
    for (const x of [-0.95, 0.95]) add(new THREE.BoxGeometry(0.23, 0.87, 1.29), dark, x, 0.5, 0)
  } else if (region === 2) {
    add(new THREE.CylinderGeometry(1.22, 1.33, 0.28, 14), frame, 0, 0.14, 0)
    const soil = kit.mat(0x455d47), leaf = kit.mat(0x72ad68)
    for (const x of [-0.62, 0, 0.62]) {
      add(new THREE.BoxGeometry(0.32, 0.13, 0.86), soil, x, 0.32, 0)
      add(new THREE.DodecahedronGeometry(0.25, 0), leaf, x, 0.57, 0.14)
      add(new THREE.DodecahedronGeometry(0.19, 0), leaf, x, 0.52, -0.25)
    }
    const canopy = kit.mat(0x99dfcb, { transparent: true, opacity: 0.43, depthWrite: false, roughness: 0.23 })
    kit.at(group, new THREE.SphereGeometry(1.22, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), canopy, 0, 0.29, 0, false).scale.y = 0.86
    const rib = new THREE.TorusGeometry(1.225, 0.039, 5, 16, Math.PI)
    for (const angle of [0, Math.PI / 2]) add(rib, frame, 0, 0.29, 0).rotation.y = angle
    add(new THREE.TorusGeometry(1.22, 0.046, 6, 24), trim, 0, 0.29, 0).rotation.x = -Math.PI / 2
  } else {
    add(new THREE.BoxGeometry(2.15, 0.18, 1.42), dark, 0, 0.09, 0)
    for (const x of [-0.82, 0.82]) {
      add(new THREE.BoxGeometry(0.23, 2.45, 0.35), frame, x, 1.25, -0.3)
      add(new THREE.BoxGeometry(0.29, 1.54, 0.45), trim, x, 0.81, -0.3)
    }
    add(new THREE.BoxGeometry(1.85, 0.26, 0.42), dark, 0, 2.35, -0.3)
    add(new THREE.BoxGeometry(0.79, 0.08, 0.34), trim, 0, 1.55, -0.2)
    add(new THREE.CylinderGeometry(0.46, 0.53, 0.1, 12), trim, 0, 0.21, 0.32)
  }
  return group
}

export function stationHub(kit: IslandKit) {
  const group = new THREE.Group()
  const alloy = kit.mat(0xaabccc, { metalness: 0.22, roughness: 0.45 })
  const hull = kit.mat(0x283e56)
  const energy = kit.mat(0x63d2ed, { emissive: 0x63d2ed, emissiveIntensity: 0.65 })
  kit.at(group, new THREE.CylinderGeometry(1.01, 1.49, 2.5, 10), hull, 0, 0.15, 0)
  kit.at(group, new THREE.CylinderGeometry(1.13, 1.43, 0.68, 10), alloy, 0, 0.96, 0)
  kit.at(group, new THREE.CylinderGeometry(0.8, 1.13, 0.65, 10), alloy, 0, 1.62, 0)
  kit.at(group, new THREE.CylinderGeometry(0.38, 0.58, 0.54, 8), energy, 0, 2.02, 0)
  const ring = kit.at(group, new THREE.TorusGeometry(1.74, 0.13, 6, 32), alloy, 0, 1.41, 0)
  ring.rotation.x = Math.PI / 2.35
  const strip = kit.at(group, new THREE.TorusGeometry(1.74, 0.062, 5, 32), energy, 0, 1.51, 0)
  strip.rotation.copy(ring.rotation)
  return group
}

function archGeometry(radius: number, rim: number, depth: number) {
  const outer = radius + rim
  const shape = new THREE.Shape()
  shape.absarc(0, 0, outer, 0, Math.PI, false)
  shape.lineTo(-radius, 0)
  shape.absarc(0, 0, radius, Math.PI, 0, true)
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 5 })
}

export function archiveLandmark(kit: IslandKit, region: number, final = false) {
  const group = new THREE.Group()
  const stone = kit.mat(0xc0a18c)
  const trim = kit.mat(0x623d5e)
  const brass = kit.mat(0xb78a50, { roughness: 0.52, metalness: 0.24 })
  const amber = kit.mat(0xffcf88, { emissive: 0xf6a656, emissiveIntensity: 0.56 })
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) =>
    kit.at(group, geometry, material, x, y, z)
  if (final) {
    add(new THREE.BoxGeometry(2.46, 0.13, 1.94), trim, 0, 0.065, 0.13)
    add(new THREE.BoxGeometry(1.95, 0.22, 1.42), stone, 0, 0.24, 0.04)
    add(new THREE.BoxGeometry(1.88, 1.18, 1.21), trim, 0, 0.95, -0.1)
    add(new THREE.CylinderGeometry(0.43, 1.12, 0.56, 4), brass, 0, 1.86, -0.1).rotation.y = Math.PI / 4
    add(new THREE.SphereGeometry(0.28, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), amber, 0, 2.13, -0.1)
    for (const x of [-0.72, 0.72]) {
      add(new THREE.BoxGeometry(0.24, 1.27, 0.25), stone, x, 0.98, 0.58)
      add(new THREE.BoxGeometry(0.2, 0.32, 0.03), amber, x, 1.07, 0.514)
      add(new THREE.CylinderGeometry(0.1, 0.19, 0.38, 8), trim, x, 1.84, 0.45)
    }
    add(new THREE.BoxGeometry(0.53, 0.68, 0.03), amber, 0, 0.68, 0.522)
    add(archGeometry(0.29, 0.12, 0.12), stone, 0, 1.04, 0.56)
    add(new THREE.BoxGeometry(1.5, 0.13, 0.34), stone, 0, 0.16, 1.02)
  } else if (region === 2) {
    add(new THREE.CylinderGeometry(0.95, 1.12, 0.22, 10), trim, 0, 0.11, 0)
    add(new THREE.CylinderGeometry(0.23, 0.42, 0.58, 8), stone, 0, 0.49, 0)
    const orbit = add(new THREE.TorusGeometry(0.74, 0.059, 7, 32), brass, 0, 1.22, 0)
    orbit.rotation.set(0.61, 0.35, -0.33)
    const outer = add(new THREE.TorusGeometry(0.91, 0.036, 6, 32), brass, 0, 1.22, 0)
    outer.rotation.set(1.03, -0.61, 0.26)
    add(new THREE.IcosahedronGeometry(0.22, 1), amber, 0, 1.22, 0)
  } else if (region === 1) {
    add(new THREE.CylinderGeometry(0.66, 0.8, 0.25, 8), trim, 0, 0.125, 0)
    add(new THREE.CylinderGeometry(0.5, 0.58, 1.45, 8), stone, 0, 0.97, 0)
    add(new THREE.CylinderGeometry(0.57, 0.54, 0.15, 8), brass, 0, 1.36, 0)
    add(new THREE.ConeGeometry(0.67, 0.82, 8), trim, 0, 2.07, 0)
    add(new THREE.BoxGeometry(0.15, 0.34, 0.04), amber, 0, 1.12, 0.51)
    add(new THREE.BoxGeometry(0.15, 0.27, 0.04), amber, 0, 0.61, 0.55)
    add(new THREE.BoxGeometry(0.66, 0.11, 0.25), brass, 0, 0.31, 0.65)
    for (const [x, height, color] of [[-0.22, 0.25, 0x81425f], [0, 0.32, 0x5c806d], [0.22, 0.21, 0x8768a0]]) {
      add(new THREE.BoxGeometry(0.13, height, 0.17), kit.mat(color), x, 0.365 + height / 2, 0.65)
    }
  } else if (region === 3) {
    add(new THREE.CylinderGeometry(1.15, 1.28, 0.22, 8), trim, 0, 0.11, 0)
    const arch = archGeometry(0.49, 0.19, 0.21)
    for (const z of [-0.56, 0.51]) {
      for (const x of [-0.59, 0.59]) add(new THREE.BoxGeometry(0.28, 1.06, 0.32), stone, x, 0.74, z)
      add(arch, brass, 0, 1.23, z - 0.1)
    }
    add(new THREE.IcosahedronGeometry(0.17, 0), amber, 0, 1.2, 0.03)
  } else {
    add(new THREE.BoxGeometry(2.1, 0.17, 1.18), trim, 0, 0.085, 0)
    for (const x of [-0.74, 0.74]) {
      add(new THREE.BoxGeometry(0.31, 1.11, 0.42), stone, x, 0.7, 0)
      add(new THREE.BoxGeometry(0.4, 0.16, 0.5), brass, x, 1.15, 0)
      add(new THREE.BoxGeometry(0.13, 0.27, 0.035), amber, x, 0.78, 0.229)
    }
    add(archGeometry(0.59, 0.22, 0.39), stone, 0, 1.23, -0.195)
    add(archGeometry(0.58, 0.065, 0.03), brass, 0, 1.23, 0.21)
    add(new THREE.OctahedronGeometry(0.14, 0), amber, 0, 1.65, 0.14)
  }
  return group
}
