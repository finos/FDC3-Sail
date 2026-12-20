import type { ClientState } from "../state"

export async function resetSailState(
  cs: Pick<ClientState, "reset">,
  reload: () => void = () => window.location.reload(),
): Promise<void> {
  await cs.reset()
  reload()
}
