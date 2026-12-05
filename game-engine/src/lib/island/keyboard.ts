export function directionForKey(key: string): -1 | 1 | null {
  if (key === 'ArrowRight' || key === 'ArrowDown') return 1
  if (key === 'ArrowLeft' || key === 'ArrowUp') return -1
  return null
}

/**
 * Keyboard moves between the island's stop badges as one group: Tab reaches the selected stop,
 * the arrow keys step along the route, Home and End jump to its ends.
 * Returns the stop to select, or null when the key does nothing here.
 */
export function stopForKey(key: string, from: number, count: number): number | null {
  if (count <= 0) return null
  const last = count - 1
  const direction = directionForKey(key)
  const to = direction !== null ? Math.max(0, Math.min(last, from + direction))
    : key === 'Home' ? 0
    : key === 'End' ? last
    : null
  return to === null || to === from ? null : to
}

/** A summary of the island for screen readers, read before the student reaches the stops. */
export function islandSummary(total: number, done: number, current: string | null): string {
  const where = current === null ? '全部關卡都已完成' : `目前在「${current}」`
  return `島嶼地圖共 ${total} 站，已完成 ${done} 站，${where}。聚焦 3D 畫面後，可用方向鍵移動角色。聚焦關卡標記後，可用方向鍵瀏覽關卡，並在下方卡片選擇前往或進入任務。`
}
