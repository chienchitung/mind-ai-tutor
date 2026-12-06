import type { GameVisualTemplate } from '../../types/game'

export type IslandBuildingKind = 'hut' | 'block' | 'neon' | 'tent' | 'tower' | 'dome' | 'city' | 'display'
export type IslandFinalKind = 'lighthouse' | 'stack' | 'castle' | 'summit' | 'spire' | 'rocket' | 'civic' | 'forum'
export type IslandDecoration = 'tropical' | 'pine' | 'block' | 'neon' | 'crystal' | 'antenna' | 'civic' | 'gallery'

/**
 * How a template's island looks. Colours are taken from the template's illustration
 * (public/template-art/*-hero.webp), so the island matches the art teachers pick it by.
 */
export interface IslandTheme {
  regions: [string, string, string, string]
  sky: number
  sea: 'water' | 'grid' | 'void'
  seaColor: number
  grass: [number, number, number, number]
  base: number
  roofs: [number, number, number, number]
  wall: number
  path: number
  pathDone: number
  ring: number
  building: IslandBuildingKind
  final: IslandFinalKind
  decoration: IslandDecoration
  hemi: [number, number, number]
  sun: number
  sunColor?: number
  fill?: [color: number, intensity: number]
  fogPuff: number
  /** Black edges on buildings (neo-brutal). */
  outline?: number
  /** Self-lit roofs and stones, with bloom (night templates). */
  glow?: boolean
  stars?: boolean
  /** Sky overhead; the sky fades from it down to `sky` at the horizon. Without it the sky is flat. */
  skyTop?: number
  skyFloor?: number
  /** Daylight sky dome and clouds. */
  daySky?: boolean
  /** Water inside the island (the lake layout); clearer than the sea around it. */
  lake?: number
  /** Shallow water ringing the coast; templates without it have no shoreline shoals. */
  shallow?: number
}

export const ISLAND_THEMES: Record<GameVisualTemplate, IslandTheme> = {
  discovery: {
    regions: ['海灣碼頭', '雨林小徑', '瞭望山丘', '燈塔海岬'],
    sky: 0xd6ecf8, skyTop: 0x6fbde6, sea: 'water', seaColor: 0x2a92bf, shallow: 0x9fe6ee,
    grass: [0x8abd72, 0x63a67b, 0x9cb76f, 0x7fbd94], base: 0xe9ce9a,
    roofs: [0xd8664a, 0x2f7f8f, 0xd9a441, 0xc4574a], wall: 0xf4ecdc,
    path: 0xd9d5c8, pathDone: 0xe3c27a, ring: 0xffc94d,
    building: 'hut', final: 'lighthouse', decoration: 'tropical',
    hemi: [0xeff8ff, 0x66978e, 1.0], sun: 1.48, sunColor: 0xffecd2, fill: [0x9adbf4, 0.37], fogPuff: 0xffffff, daySky: true,
  },
  'neo-brutal': {
    regions: ['底板區', '零件區', '組裝區', '成品台'],
    sky: 0xfff1b8, skyTop: 0xffd84a, sea: 'water', seaColor: 0x79bdcb,
    grass: [0xfcd72c, 0xfa8fb0, 0xfaac54, 0x9f86ff], base: 0xffffff,
    roofs: [0x7849fa, 0xfa5b8b, 0x57e5f7, 0x111111], wall: 0xffffff,
    path: 0xffffff, pathDone: 0x111111, ring: 0x7c5cff,
    building: 'block', final: 'stack', decoration: 'block',
    hemi: [0xfff8ef, 0x9da5c7, 1.14], sun: 1.25, fill: [0xdccfff, 0.26], fogPuff: 0xffffff, outline: 0x111111,
  },
  arcade: {
    regions: ['新手港', '霓虹街區', '電路高塔', '頭目城堡'],
    sky: 0x111833, skyTop: 0x040917, skyFloor: 0x080e24, sea: 'grid', seaColor: 0x101d38,
    grass: [0x294c74, 0x35466b, 0x443a66, 0x4d3867], base: 0x1c2847,
    roofs: [0x61ceeb, 0xd27eba, 0xecc178, 0x579bd4], wall: 0x243353,
    path: 0x34446a, pathDone: 0x74b6da, ring: 0x62e2ff,
    building: 'neon', final: 'castle', decoration: 'neon',
    hemi: [0x9bafff, 0x212346, 0.97], sun: 0.59, sunColor: 0xbdd5ff, fill: [0xc776e0, 0.41], fogPuff: 0x5a4fa8, glow: true, stars: true,
  },
  'forest-camp': {
    regions: ['湖畔營地', '松林步道', '溪谷吊橋', '山頂瞭望'],
    sky: 0xeef3e2, skyTop: 0xa9d3e8, sea: 'water', seaColor: 0x83b6ad, lake: 0x479b9a, shallow: 0xb8d6bc,
    grass: [0x96b167, 0x77975f, 0xa3ae6f, 0x9ca67c], base: 0xd8b36d,
    roofs: [0xc37438, 0xe3ad48, 0x6f8d52, 0xb5532f], wall: 0xfff7dd,
    path: 0xcdbf98, pathDone: 0xa0703f, ring: 0xe3ad48,
    building: 'tent', final: 'summit', decoration: 'pine',
    hemi: [0xfff2d7, 0x789481, 0.94], sun: 1.38, sunColor: 0xffdcaa, fill: [0xa9d7da, 0.32], fogPuff: 0xffffff, daySky: true,
  },
  'arcane-archive': {
    regions: ['入館前庭', '書塔迴廊', '星象天台', '終章大殿'],
    sky: 0x2e1a36, skyTop: 0x120914, sea: 'water', seaColor: 0x281633,
    grass: [0x65637c, 0x786481, 0x857388, 0x776284], base: 0x463d54,
    roofs: [0x704487, 0x3e8c75, 0xd9b261, 0x8a3f6f], wall: 0xf1d9ae,
    path: 0xc9a273, pathDone: 0xf0c46a, ring: 0xf0c46a,
    building: 'tower', final: 'spire', decoration: 'crystal',
    hemi: [0xbeaadf, 0x62405d, 0.98], sun: 0.91, sunColor: 0xffd5ac, fill: [0xb188e7, 0.55], fogPuff: 0x9a86c4, glow: true, stars: true,
  },
  'orbital-lab': {
    regions: ['發射平台', '資料艙', '溫室實驗區', '火箭發射場'],
    sky: 0x0d1730, skyTop: 0x030713, skyFloor: 0x1b3255, sea: 'void', seaColor: 0x0d1730,
    grass: [0xabbacb, 0x97adbf, 0x9fbab2, 0xadb7c2], base: 0x2160ba,
    roofs: [0x6ebbe6, 0x2160ba, 0x6fb75f, 0xc76936], wall: 0xf1f3f5,
    path: 0x6b8399, pathDone: 0x56b3dc, ring: 0x82edff,
    building: 'dome', final: 'rocket', decoration: 'antenna',
    hemi: [0xcbdcff, 0x455476, 1.12], sun: 1.31, sunColor: 0xffe9d7, fill: [0x659eff, 0.73], fogPuff: 0x5ce0ff, glow: true, stars: true,
  },
  'city-district': {
    regions: ['迎賓廣場', '商業街區', '社區綠地', '市政中心'],
    sky: 0xcfefff, skyTop: 0x62b8ed, skyFloor: 0x7fb8d4, sea: 'void', seaColor: 0xcfefff,
    grass: [0xe3eef1, 0xc9dbe4, 0xc4dbc8, 0xd6e5ed], base: 0x36748f,
    roofs: [0x067e9e, 0x205bb0, 0x258478, 0x096781], wall: 0xf0f8fa,
    path: 0x839aab, pathDone: 0x4ac7f1, ring: 0x64e6ff,
    building: 'city', final: 'civic', decoration: 'civic',
    hemi: [0xeffaff, 0x7391ae, 1.14], sun: 1.6, sunColor: 0xfff0ce, fill: [0x88dfff, 0.45], fogPuff: 0xe8f8ff,
  },
  'story-gallery': {
    regions: ['入館前廳', '線索展間', '觀點長廊', '故事圓桌'],
    sky: 0x32212a, skyTop: 0x20141e, skyFloor: 0x4b2b30, sea: 'void', seaColor: 0x32212a,
    grass: [0xe2bf96, 0xd7b897, 0xe5c5a2, 0xdcb19a], base: 0x674235,
    roofs: [0x833f4b, 0x4c7566, 0x874e42, 0x76613a], wall: 0xffe5c6,
    path: 0xb68b6b, pathDone: 0xf6c780, ring: 0xffcf89,
    building: 'display', final: 'forum', decoration: 'gallery',
    hemi: [0xffebd0, 0x8e5d67, 0.88], sun: 1.15, sunColor: 0xffd5a1, fill: [0xffbb9d, 0.4], fogPuff: 0x8c625e,
  },
}

export function islandThemeFor(template: GameVisualTemplate) {
  return ISLAND_THEMES[template]
}

/** Kenney "Nature Kit" models (CC0, see public/island/kenney/License.txt). */
export const ISLAND_MODELS = [
  'tree_palm', 'tree_palmTall', 'tree_default', 'tree_oak', 'plant_bush', 'plant_bushLarge', 'rock_largeA', 'rock_smallA',
  'flower_redA', 'flower_yellowA', 'canoe', 'tree_pineRoundA', 'tree_pineTallA', 'tree_pineDefaultA', 'tent_detailedOpen',
  'tent_smallClosed', 'campfire_stones', 'log_stack', 'stump_round', 'mushroom_redGroup', 'rock_largeB', 'lily_large',
  'statue_obelisk', 'statue_column', 'statue_ring', 'sign',
] as const
export type IslandModelName = typeof ISLAND_MODELS[number]

/** Which models each decoration style scatters around the plots. */
export const DECORATION_MODELS: Record<IslandDecoration, IslandModelName[]> = {
  tropical: ['tree_palm', 'tree_palmTall', 'tree_default', 'tree_oak', 'plant_bush', 'rock_largeA', 'flower_redA', 'flower_yellowA'],
  pine: ['tree_pineRoundA', 'tree_pineTallA', 'tree_pineDefaultA', 'stump_round', 'mushroom_redGroup', 'rock_largeB', 'log_stack', 'plant_bushLarge'],
  block: [],
  neon: [],
  crystal: ['statue_obelisk', 'statue_column', 'statue_ring'],
  antenna: [],
  civic: [],
  gallery: [],
}
