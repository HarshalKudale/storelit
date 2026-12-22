export type Measure = (text: string, size: number) => number
export interface Fitted {
  size: number
  lines: string[]
}

function wrap(words: string[], width: number, size: number, measure: Measure): string[] | null {
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    if (measure(word, size) > width) return null
    const next = line ? `${line} ${word}` : word
    if (measure(next, size) <= width) line = next
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

/** Largest size from max to min at which the text fits. Null means it does not fit: never clip. */
export function fitText(
  text: string,
  box: { width: number; height: number },
  opts: { max: number; min: number; lines: number; lineHeight: number },
  measure: Measure,
): Fitted | null {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return { size: opts.max, lines: [] }
  for (let size = Math.floor(opts.max); size >= Math.ceil(opts.min); size--) {
    let lines = wrap(words, box.width, size, measure)
    if (!lines || lines.length > opts.lines || lines.length * size * opts.lineHeight > box.height) continue
    // Balance: the narrowest width that keeps the same number of lines avoids a lone last word.
    let lo = 0
    let hi = box.width
    while (hi - lo > 1) {
      const mid = (lo + hi) / 2
      const attempt = wrap(words, mid, size, measure)
      if (attempt && attempt.length === lines.length) {
        hi = mid
        lines = attempt
      } else lo = mid
    }
    return { size, lines }
  }
  return null
}
