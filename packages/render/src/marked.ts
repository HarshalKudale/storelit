/** Words between two stars stand out: `Know your *soil*`. A star on its own is a star. */
export { marked, plainWords } from '@storelit/schema'

/** The marked parts of a text on the lines it was broken into. */
export function onLine(text: string, lines: readonly string[], spans: readonly [number, number][]) {
  const out: { line: number; from: number; to: number }[] = []
  if (!spans.length) return out
  let at = 0
  lines.forEach((words, line) => {
    // Lines hold the words of the text with single spaces between them.
    const places = [...words].flatMap((c, i) => {
      if (c === ' ') return []
      while (/\s/.test(text[at] ?? 'x')) at++
      return [[i, at++] as const]
    })
    for (const [a, b] of spans) {
      const inside = places.filter(([, p]) => p >= a && p < b)
      if (inside.length) out.push({ line, from: inside[0]![0], to: inside.at(-1)![0] + 1 })
    }
  })
  return out
}
