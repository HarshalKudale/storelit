/**
 * SVG files. Workers cannot read them, so they are drawn here, large, and are pictures like any other from then on.
 * They are only ever shown as an image, where nothing in them can run or fetch anything.
 */

export const SVG = 'image/svg+xml'
/** Longer side of the picture. Twice the largest place a template has for a logo. */
const LONG = 2048

async function rootOf(file: Blob) {
  const root = new DOMParser().parseFromString(await file.text(), SVG).documentElement
  // Copied out of a web page, where it may be left out.
  if (root.localName === 'svg' && !root.namespaceURI)
    throw new Error('This SVG file lacks xmlns="http://www.w3.org/2000/svg" in its first tag. Add it and try again.')
  // A damaged file gives a page about the error instead.
  if (!(root instanceof SVGSVGElement)) throw new Error('This SVG file is damaged and cannot be read.')
  return root
}

/** What to tell about a file that may not look here as it does where it was made. */
export async function svgRemark(file: Blob): Promise<string | undefined> {
  if (file.type !== SVG) return undefined
  const root = await rootOf(file)
  const all = [...root.querySelectorAll('*')]
  const linked = all.some((e) => /^(image|use)$/.test(e.localName) && /^\s*(?!data:|#|\s)./i.test(hrefOf(e)))
  if (linked)
    return 'It links to a picture that is not in the file, so that part is missing. Save it with the picture in it.'
  const words = all.some((e) => e.localName === 'text' && e.textContent?.trim())
  const ownFont = all.some((e) => e.localName === 'style' && /@font-face[^}]*data:/.test(e.textContent ?? ''))
  if (words && !ownFont)
    return 'It has words in it, which are drawn with the fonts of this computer. If they look different, save it with its text turned into outlines.'
  return undefined
}
const hrefOf = (e: Element) => e.getAttribute('href') ?? e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? ''

/** A file that can be drawn anywhere: an SVG as a large PNG, anything else as it is. */
export async function drawable(file: Blob): Promise<Blob> {
  if (file.type !== SVG) return file
  const root = await rootOf(file)
  // Sizes that depend on a page, such as 100% or 1em, count as none.
  const [w, h] = [root.width.baseVal.value, root.height.baseVal.value]
  const view = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const seen = view.length === 4 && view[2]! > 0 && view[3]! > 0
  if (!(w > 0 && h > 0) && !seen)
    throw new Error('This SVG file does not say how large it is. Save it again with a size or a viewBox.')
  if (!seen) root.setAttribute('viewBox', `0 0 ${w} ${h}`)
  const ratio = w > 0 && h > 0 ? w / h : view[2]! / view[3]!
  const width = Math.max(1, Math.round(LONG * Math.min(1, ratio)))
  const height = Math.max(1, Math.round(LONG * Math.min(1, 1 / ratio)))
  root.setAttribute('width', String(width))
  root.setAttribute('height', String(height))
  // The file's own styles would win over those two. This is not `root.style`, which our content policy leaves empty.
  const size = `width:${width}px!important;height:${height}px!important;min-width:0!important;max-width:none!important`
  root.setAttribute('style', `${root.getAttribute('style') ?? ''};${size}`)

  // Standing still, so that it looks the same whenever it is drawn.
  for (const e of root.querySelectorAll('animate, animateTransform, animateMotion, set')) e.remove()
  const still = root.ownerDocument.createElementNS(root.namespaceURI, 'style')
  still.textContent = '*{animation:none!important;transition:none!important}'
  root.append(still)
  const text = new XMLSerializer()
    .serializeToString(root)
    // And the same on a dark desktop as on a light one, and in the hidden browser.
    .replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, '(max-width:0px)')
    .replace(/\(\s*prefers-color-scheme\s*:\s*light\s*\)/gi, '(min-width:0px)')

  const image = new Image()
  // Not a blob's address: a picture from one cannot be read back when it holds a piece of a page.
  image.src = `data:${SVG};charset=utf-8,${encodeURIComponent(text)}`
  await image.decode().catch(() => {
    throw new Error('This browser cannot draw the SVG file.')
  })
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, width, height)
  const { data } = ctx.getImageData(0, 0, width, height)
  let empty = true
  for (let i = 3; i < data.length && empty; i += 4) empty = data[i] === 0
  if (empty) throw new Error('This SVG file draws nothing. If it is animated, save it as it looks at the end.')
  // Never exported, only handed on to be drawn. Our own PNG writer would hold up the page for a third of a second.
  return canvas.convertToBlob({ type: 'image/png' })
}
