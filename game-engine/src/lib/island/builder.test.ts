import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { GameVisualTemplate } from '../../types/game'
import { CAMP_BRIDGE_START, LAYOUT_FOR_TEMPLATE } from './layout'
import { ISLAND_THEMES } from './themes'
import { planWalk, sampleWalk, standPoint, type Point } from './walker'
import { buildLand, buildRoute, markShared, type IslandRouteStop } from './builder'

const templates: GameVisualTemplate[] = ['discovery', 'neo-brutal', 'arcade', 'forest-camp', 'arcane-archive', 'orbital-lab']
const stops: IslandRouteStop[] = [
  { status: 'done', intro: true, final: false },
  { status: 'done', intro: false, final: false },
  { status: 'current', intro: false, final: false },
  { status: 'locked', intro: false, final: false },
  { status: 'locked', intro: false, final: true },
]

describe('island builder', () => {
  it('builds land and a route for every template without models', () => {
    templates.forEach(template => {
      const land = buildLand(ISLAND_THEMES[template], LAYOUT_FOR_TEMPLATE[template], {})
      expect(land.regions).toHaveLength(4)
      const route = buildRoute(ISLAND_THEMES[template], land.spots, stops, {})
      expect(route.labels).toHaveLength(stops.length)
      const sites = route.root.children.filter(object => object instanceof THREE.Group)
      expect(sites.map(site => site.position.toArray())).toEqual(
        land.spots.slice(0, stops.length).map(spot => [spot.x, spot.y, spot.z]),
      )
      route.root.traverse(object => {
        if (object instanceof THREE.Mesh) expect((object.material as THREE.Material).visible).toBe(true)
      })
      land.dispose(); route.dispose()
    })
  })

  it('only the forest lake gets a reflective lake, and only the neon template has separate stages', () => {
    const forest = buildLand(ISLAND_THEMES['forest-camp'], 'lake', {})
    expect(forest.lake).not.toBeNull()
    expect(buildLand(ISLAND_THEMES.discovery, 'archipelago', {}).lake).toBeNull()
    expect(buildLand(ISLAND_THEMES.arcade, 'hexes', {}).stages).toHaveLength(17)
  })

  it('places loaded models as copies and keeps their geometry when the island is disposed', () => {
    const geometry = new THREE.ConeGeometry(0.5, 1, 6)
    const palm = markShared(new THREE.Group().add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial())))
    let disposed = false
    geometry.addEventListener('dispose', () => { disposed = true })
    const land = buildLand(ISLAND_THEMES.discovery, 'archipelago', { tree_palm: palm, tree_palmTall: palm })
    let copies = 0
    land.root.traverse(o => { if ((o as THREE.Mesh).geometry === geometry) copies++ })
    expect(copies).toBeGreaterThan(0)
    land.dispose()
    expect(disposed).toBe(false)
  })
})

describe('island readability', () => {
  const rings = (root: THREE.Object3D, test: (m: THREE.Mesh) => boolean) => {
    const found: THREE.Mesh[] = []
    root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry instanceof THREE.RingGeometry && test(m)) found.push(m) })
    return found
  }
  const isShoal = (m: THREE.Mesh) => (m.material as THREE.MeshBasicMaterial).vertexColors === true

  it('rings the coasts with shallow water above the waves where the template has shallows', () => {
    for (const template of templates) {
      const land = buildLand(ISLAND_THEMES[template], LAYOUT_FOR_TEMPLATE[template], {})
      land.root.updateMatrixWorld(true)
      const heights: number[] = []
      const vertex = new THREE.Vector3()
      land.root.traverse(object => {
        if (!(object instanceof THREE.Mesh) || !isShoal(object)) return
        vertex.fromBufferAttribute(object.geometry.attributes.position, 0).applyMatrix4(object.matrixWorld)
        heights.push(vertex.y)
      })
      if (template === 'discovery' || template === 'forest-camp') {
        expect(heights.length, template).toBeGreaterThan(5)
        // The sea sits at -0.35 and its waves rise about 0.22.
        heights.forEach(height => expect(height).toBeGreaterThan(-0.35 + 0.22))
      } else {
        expect(heights, template).toHaveLength(0)
      }
      land.dispose()
    }
  })

  const down = new THREE.Vector3(0, -1, 0)
  const hasGround = (ground: THREE.Object3D, point: Point) => {
    const origin = new THREE.Vector3(point.x, point.y + 0.04, point.z)
    return new THREE.Raycaster(origin, down, 0, 0.075).intersectObject(ground, true).length > 0
  }

  it.each(templates)('supports every %s stop and the player stance beside it', template => {
    const layout = LAYOUT_FOR_TEMPLATE[template]
    const land = buildLand(ISLAND_THEMES[template], layout, {})
    land.root.updateMatrixWorld(true)
    for (const spot of land.spots) {
      for (const point of [spot, standPoint(spot, layout)]) {
        expect(hasGround(land.regions[spot.region], point), JSON.stringify(point)).toBe(true)
      }
    }
    land.dispose()
  })

  it.each([
    ['forest-camp', CAMP_BRIDGE_START, CAMP_BRIDGE_START + 1],
    ['arcane-archive', 9, 12],
    ['discovery', 5, 8],
    ['arcade', 13, 16],
  ] as const)('supports the %s walking route across its connected platforms', (template, start, end) => {
    const layout = LAYOUT_FOR_TEMPLATE[template]
    const land = buildLand(ISLAND_THEMES[template], layout, {})
    land.root.updateMatrixWorld(true)
    const from = standPoint(land.spots[start], layout)
    const walk = planWalk(layout, land.spots, from, start, start + 1, end)
    expect(walk.hops).not.toContain(true)
    for (let i = 0; i <= 30; i++) {
      const { position } = sampleWalk(walk, walk.total * i / 30)
      expect(hasGround(land.root, position), JSON.stringify(position)).toBe(true)
    }
    land.dispose()
  })

  it('gives every arcade stage a glowing rim', () => {
    const land = buildLand(ISLAND_THEMES.arcade, 'hexes', {})
    land.stages.forEach(stage => {
      const rim = rings(stage, m => (m.material as THREE.MeshBasicMaterial).toneMapped === false)
      expect(rim).toHaveLength(1)
    })
  })
})
