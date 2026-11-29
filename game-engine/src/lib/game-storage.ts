export function gameStorageKey(gameId: string | undefined, key: string): string {
  if (!gameId) return key

  const baseKey = `game:${gameId}:${key}`
  // The assignment pointer itself must stay at the game level so a newly
  // opened class link can switch the active namespace. Every other device-
  // local value is isolated by assignment to prevent reused games from
  // carrying progress, identity, or timers between cohorts.
  if (key === 'game_assignment_id' || typeof window === 'undefined') return baseKey

  const assignmentId = window.localStorage?.getItem(`game:${gameId}:game_assignment_id`)
  return assignmentId ? `game:${gameId}:assignment:${assignmentId}:${key}` : baseKey
}

/**
 * Points this game's storage at a class link's assignment, or at none. The pointer is shared by
 * every tab of the game, so a tab claims it again whenever it is brought back to the front.
 */
export function claimAssignment(gameId: string, assignmentId: string | null) {
  const key = gameStorageKey(gameId, 'game_assignment_id')
  if (assignmentId) window.localStorage.setItem(key, assignmentId)
  else window.localStorage.removeItem(key)
}

/**
 * Whether a change another tab made to localStorage (a `storage` event's key; null when storage
 * was cleared) concerns this tab of the game, which plays `assignmentId` (null for the plain link).
 *
 * Never the shared assignment pointer: two tabs on different links of the same game each claim it
 * as they load, and reloading for the other's claim made them take it back from each other forever.
 */
export function storageChangeConcerns(gameId: string | undefined, assignmentId: string | null, key: string | null): boolean {
  if (key === null) return true
  if (!gameId) return !key.startsWith('game:')
  const base = `game:${gameId}:`
  if (key === `${base}game_assignment_id`) return false
  const assignmentBase = `${base}assignment:`
  if (assignmentId) return key.startsWith(`${assignmentBase}${assignmentId}:`)
  return key.startsWith(base) && !key.startsWith(assignmentBase)
}
