import type { DirectoryApp } from "../../types/common"

/** Distinct categories across the directory, sorted for the filter ribbon. */
export function getAppCategories(apps: DirectoryApp[]): string[] {
  const categories = new Set<string>()
  for (const app of apps) {
    for (const category of app.categories ?? []) {
      categories.add(category)
    }
  }
  return [...categories].sort()
}

/**
 * Apps in `category` (all when null) whose title, name, appId or description
 * contains every whitespace-separated word of `query`, case-insensitive.
 */
export function filterApps(
  apps: DirectoryApp[],
  query: string,
  category: string | null,
): DirectoryApp[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return apps.filter(app => {
    if (category !== null && !app.categories?.includes(category)) {
      return false
    }
    if (words.length === 0) {
      return true
    }
    const haystack = [app.title, app.name ?? "", app.appId, app.description ?? ""]
      .join(" ")
      .toLowerCase()
    return words.every(word => haystack.includes(word))
  })
}
