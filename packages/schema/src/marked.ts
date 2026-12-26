/**
 * Words between two stars stand out: `Know your *soil*`. Returns the words without the stars, and where the marked ones
 * are. A star on its own, or beside a space, is a star.
 */
export function marked(text: string): { words: string; spans: [number, number][] } {
  const spans: [number, number][] = []
  let words = ''
  let from = 0
  for (const m of text.matchAll(/\*(?=[^\s*])([^*]*[^\s*])\*/g)) {
    words += text.slice(from, m.index)
    spans.push([words.length, words.length + m[1]!.length])
    words += m[1]
    from = m.index + m[0].length
  }
  return { words: words + text.slice(from), spans }
}
/** For everywhere that has only plain words, such as a listing's text. */
export const plainWords = (text: string) => marked(text).words
