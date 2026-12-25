/** The page of this shop that asked for the sign-in, if one did (the router's state is untyped). */
export function nextAfterSignIn(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('next' in state)) return undefined
  return typeof state.next === 'string' ? state.next : undefined
}
