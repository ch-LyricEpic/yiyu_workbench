import type { AppLink } from './types'

/**
 * 按 pinnedOrder 排列固定的应用。
 * 未出现在 order 里的固定应用会按应用库里的原顺序排在后面，方便新固定的应用自动出现。
 */
export function orderPinnedApps(apps: AppLink[], order: string[]): AppLink[] {
  const pinned = apps.filter((app) => app.pinned)
  const byId = new Map(pinned.map((app) => [app.id, app]))
  const result: AppLink[] = []

  for (const id of order) {
    const app = byId.get(id)
    if (!app) continue
    result.push(app)
    byId.delete(id)
  }

  return [...result, ...byId.values()]
}
