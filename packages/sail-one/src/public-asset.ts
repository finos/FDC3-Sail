/**
 * URL for a file under Vite `public/`, respecting `base` (e.g. `/sail-one/`
 * on the docs site). `path` may be `icons/…` or `/icons/…`.
 */
export function publicAsset(path: string): string {
  const relative = path.replace(/^\//, "")
  return `${import.meta.env.BASE_URL}${relative}`
}
