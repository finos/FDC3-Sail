/** Unwrap Vite `ObjectHook` values so tests can call plugin hooks as functions. */
export function asHookFn<TArgs extends unknown[], TResult>(
  hook: unknown,
): (...args: TArgs) => TResult {
  if (typeof hook === "function") {
    return hook as (...args: TArgs) => TResult
  }
  if (hook !== null && typeof hook === "object") {
    const handler = (hook as Record<string, unknown>).handler
    if (typeof handler === "function") {
      return handler as (...args: TArgs) => TResult
    }
  }
  throw new Error("Expected a Vite plugin hook function")
}
