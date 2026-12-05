import type { IslandLayout, IslandSpot } from './layout'

export interface IslandFrame {
  /** Where the camera looks: the middle of the island's open part. */
  center: { x: number; y: number; z: number }
  /** How far back the camera sits along its viewing direction. */
  distance: number
}

export const MIN_DISTANCE = 8
/** How far the student may zoom out by hand; the framing itself goes further when a narrow view needs it. */
export const MAX_DISTANCE = 46
/** Land and decoration reach about this far around each stop. */
const LAND_MARGIN = 2
const AROUND = [[0, 0], [LAND_MARGIN, 0], [-LAND_MARGIN, 0], [0, LAND_MARGIN], [0, -LAND_MARGIN]] as const
/** Stop badges float about this high over the ground, unless the caller gives each stop's height. */
const BADGE_HEIGHT = 2.5
/** Keep a little air between the outermost point and the frame edge. */
const FRAME_FILL = 0.94

type Vec = { x: number; y: number; z: number }
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: Vec, b: Vec) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
const normalize = (a: Vec) => { const l = Math.hypot(a.x, a.y, a.z); return { x: a.x / l, y: a.y / l, z: a.z / l } }

const DEFAULT_DIRECTION = normalize({ x: 11, y: 13.5, z: 17.5 })
const STREET_DIRECTION = normalize({ x: 10, y: 22, z: 14 })
const GALLERY_DIRECTION = normalize({ x: -9, y: 14, z: 22 })

/** A high view shows the street network, while the gallery is seen from its open front. */
export function islandViewDirection(layout?: IslandLayout): Vec {
  if (layout === 'streets') return STREET_DIRECTION
  if (layout === 'exhibits') return GALLERY_DIRECTION
  return DEFAULT_DIRECTION
}

/**
 * Frames the part of the island the student's route has opened, so it fills the view:
 * a two-region island is shown close up, and the camera pulls back as regions open.
 */
export function frameOpenIsland(spots: IslandSpot[], stopCount: number, aspect: number, fovDegrees: number, badgeHeights: number[] = [], anchors: readonly Vec[] = [], direction = DEFAULT_DIRECTION): IslandFrame {
  const open = spots.slice(0, Math.max(1, Math.min(stopCount, spots.length)))
  const visible = [...open, ...anchors]
  const xs = visible.map(s => s.x), zs = visible.map(s => s.z), ys = visible.map(s => s.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs)
  const center = { x: (minX + maxX) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, z: (minZ + maxZ) / 2 }
  // Exact fit: for each point that must show (the land around every open stop, at ground level
  // and at badge height) find how far back the camera has to be for it to land inside the frame
  // edge, and take the furthest. The camera looks at `center` along a fixed direction.
  const forward = { x: -direction.x, y: -direction.y, z: -direction.z }
  const right = normalize(cross(forward, { x: 0, y: 1, z: 0 }))
  const up = cross(right, forward)
  const tanV = Math.tan((fovDegrees * Math.PI) / 360) * FRAME_FILL
  const tanH = Math.tan((fovDegrees * Math.PI) / 360) * Math.max(aspect, 0.1) * FRAME_FILL
  let distance = MIN_DISTANCE
  const fit = (x: number, y: number, z: number) => {
    const offset = { x: x - center.x, y: y - center.y, z: z - center.z }
    // The projected point fits when its offset is within its depth times the half-angle tangent.
    const back = dot(offset, direction)
    distance = Math.max(distance, Math.abs(dot(offset, right)) / tanH + back, Math.abs(dot(offset, up)) / tanV + back)
  }
  open.forEach((s, i) => {
    for (const [dx, dz] of AROUND) {
      fit(s.x + dx, s.y, s.z + dz)
      fit(s.x + dx, s.y + (badgeHeights[i] ?? BADGE_HEIGHT), s.z + dz)
    }
  })
  anchors.forEach(point => fit(point.x, point.y, point.z))
  return { center, distance }
}
