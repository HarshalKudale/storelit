/** Which presets were opened last, for the Overview. A matter of this browser, not of the project. */
const KEY = 'storelit.opened'
const MOST = 24

const all = (): Record<string, string[]> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}
/** Addresses, the newest first. */
export const openedLast = (projectId: string): string[] => all()[projectId] ?? []
export function remember(projectId: string, address: string) {
  try {
    const now = [address, ...openedLast(projectId).filter((a) => a !== address)].slice(0, MOST)
    localStorage.setItem(KEY, JSON.stringify({ ...all(), [projectId]: now }))
  } catch {
    // Without storage the Overview shows where to begin instead.
  }
}
