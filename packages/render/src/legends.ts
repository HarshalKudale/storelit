/**
 * What is printed on keys, in an alphabet of our own: lines on a grid 4 wide and 6 high, drawn as thin shapes. No font
 * is needed, and it stays sharp however close the camera comes.
 */
import * as THREE from 'three'

/** Points are written as two digits, x and y. Lines are parted by spaces. */
const GLYPHS: Record<string, string> = {
  A: '002640 1232',
  B: '000636453414 143442311000 0010 0636',
  C: '45362615110110203041 1615',
  D: '0006264441200000',
  E: '46060040 0333',
  F: '460600 0333',
  G: '4536160501103041434323',
  H: '0006 4046 0343',
  I: '2026',
  J: '3631201001',
  K: '0006 4602 1340',
  L: '060040',
  M: '0006234640',
  N: '00064046',
  O: '1636454130100105161636',
  P: '0006364544330303',
  Q: '16364541301001051636 2240',
  R: '00063645443303 2340',
  S: '45361605041333424130100001',
  T: '0646 2620',
  U: '0601103041464641',
  V: '062046',
  W: '0610243046',
  X: '0046 0640',
  Y: '062346 2320',
  Z: '06460040',
  0: '1636454130100105161636 0145',
  1: '052620 1030',
  2: '05163645440040',
  3: '0516364534433110001 1434',
  4: '36020242 3630',
  5: '460604344341301001',
  6: '45361605011030414233130302',
  7: '064620',
  8: '14342333424130100102131434454536161605041414',
  9: '01103041453616050413334444',
  '-': '1333',
  '=': '1232 1434',
  '+': '0343 2125',
  '*': '1535 1135 1531',
  '/': '1036',
  '\\': '1630',
  '[': '36161030',
  ']': '16363010',
  ';': '2425 2210',
  "'": '2624',
  '`': '1634',
  ',': '2210',
  '.': '2021',
  '<': '4313 2413 2213',
  '>': '0333 2433 2233',
  '^': '2125 1425 3425',
  v: '2521 1221 3221',
}
/** Words that go on a key whole. */
export const ROWS: readonly (readonly string[])[] = [
  ['ESC', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'DEL'],
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '<'],
  ['TAB', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'],
  ['CAPS', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'ENTER'],
  ['SHIFT', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'SHIFT'],
  ['FN', 'CTRL', '', 'ALT', '', 'ALT', 'CTRL', '<', 'v', '>'],
]
export const PAD: readonly (readonly string[])[] = [
  ['', '', '', ''],
  ['', '/', '*', '-'],
  ['7', '8', '9', '+'],
  ['4', '5', '6', ''],
  ['1', '2', '3', ''],
  ['0', '.', ',', '='],
]

function linesOf(glyph: string) {
  return glyph.split(' ').map((line) => {
    const points: [number, number][] = []
    for (let i = 0; i + 1 < line.length; i += 2) points.push([Number(line[i]), Number(line[i + 1])])
    return points
  })
}

export interface Legend {
  text: string
  /** Middle of the key. */
  x: number
  y: number
  /** Height of a letter. */
  size: number
}
/** All legends as one flat shape that looks along z. */
export function legends(list: readonly Legend[]): THREE.BufferGeometry {
  const at: number[] = []
  for (const { text, x, y, size } of list) {
    const unit = size / 6
    const thick = unit * 0.34
    const wide = text.length * 4 + (text.length - 1) * 1.7
    ;[...text].forEach((letter, n) => {
      const left = x + (n * 5.7 - wide / 2) * unit
      for (const line of linesOf(GLYPHS[letter]!))
        for (let i = 0; i + 1 < line.length; i++) {
          const [ax, ay] = [left + line[i]![0] * unit, y + (line[i]![1] - 3) * unit]
          const [bx, by] = [left + line[i + 1]![0] * unit, y + (line[i + 1]![1] - 3) * unit]
          const long = Math.hypot(bx - ax, by - ay)
          if (!long) continue
          // Each stroke reaches a little past its ends, so that corners close.
          const [dx, dy] = [((bx - ax) / long) * thick, ((by - ay) / long) * thick]
          const corner = (px: number, py: number, along: number, side: number) =>
            at.push(px + dx * along - dy * side, py + dy * along + dx * side, 0)
          corner(ax, ay, -1, -1)
          corner(bx, by, 1, -1)
          corner(bx, by, 1, 1)
          corner(ax, ay, -1, -1)
          corner(bx, by, 1, 1)
          corner(ax, ay, -1, 1)
        }
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3))
  g.computeVertexNormals()
  return g
}
