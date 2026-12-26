// Draws the sample products in fixtures/samples/. The products are invented and drawn by us, so they can be committed.
// Parts of their interface, cut from the captures with round corners as `storelit cut` does, go to fixtures/pieces/.
// Those of folding phones go to fixtures/folding/. Run: node scripts/make-samples.ts [--folding]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { samples } from './samples/index.ts'
import type { Sample } from './samples/types.ts'

const font = readFileSync(
  'apps/web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
).toString('base64')
const base = `@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}html,body{height:100%;overflow:hidden}
body{font-family:Inter;-webkit-font-smoothing:antialiased;position:relative}i{font-style:normal;display:block}`

const browser = await chromium.launch()
/** The card of a screen that holds some words: the closest thing round them that has a ground and round corners of its own. */
const cardWith = (words: string) => {
  const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (all.nextNode()) {
    if (!all.currentNode.textContent!.includes(words)) continue
    for (let e = all.currentNode.parentElement; e; e = e.parentElement) {
      const { backgroundColor, borderTopLeftRadius } = getComputedStyle(e)
      const { x, y, width, height } = e.getBoundingClientRect()
      if (Number.parseFloat(borderTopLeftRadius) >= 7 && !/, 0\)$/.test(backgroundColor) && width > 80)
        return { x, y, width, height, radius: Number.parseFloat(borderTopLeftRadius) }
    }
  }
  throw new Error(`No card says "${words}"`)
}
/** Cut from the capture, with nothing in its corners. */
const cutOut = async ([from, at]: [
  string,
  { x: number; y: number; width: number; height: number; radius: number },
]) => {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${from}`)).blob())
  const canvas = new OffscreenCanvas(at.width, at.height)
  const ctx = canvas.getContext('2d')!
  ctx.roundRect(0, 0, at.width, at.height, at.radius)
  ctx.clip()
  ctx.drawImage(image, -at.x, -at.y)
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
}
interface Piece {
  file: string
  from: string
  at: number[]
}
const pieces: Piece[] = []
async function draw(s: Sample, sets: Sample['sets'], folder: string) {
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  const files: string[] = []
  for (const set of sets) {
    const page = await browser.newPage({
      viewport: { width: set.width, height: set.height },
      deviceScaleFactor: set.scale,
    })
    let n = 0
    for (const [name, html] of Object.entries(set.screens)) {
      await page.setContent(
        `<style>${base}${s.css}${set.zoom ? `html{zoom:${set.zoom}}` : ''}</style><body class="${set.prefix === 'tablet' || set.prefix === 'inner' ? 'pad' : ''}">${html}</body>`,
      )
      await page.evaluate(() => document.fonts.ready)
      const file = `${set.prefix}-${++n}-${name}.png`
      const shot = await page.screenshot({ path: `${folder}/${file}` })
      files.push(file)
      if (folder.startsWith('fixtures/samples')) {
        const words = s.pieces.filter(([screen]) => screen === name).map(([, words]) => words)
        for (const [i, w] of words.entries()) {
          const card = await page.evaluate(cardWith, w)
          const by = set.scale
          // Whole pixels, and nothing past the edge of the screen.
          const [x, y] = [Math.round(card.x * by), Math.round(card.y * by)]
          const size = [set.width * by, set.height * by] as const
          const [width, height] = [
            Math.min(Math.round(card.width * by), size[0] - x),
            Math.min(Math.round(card.height * by), size[1] - y),
          ]
          const png = await page.evaluate(cutOut, [
            shot.toString('base64'),
            { x, y, width, height, radius: card.radius * by },
          ] as Parameters<typeof cutOut>[0])
          const piece = `piece-${set.prefix}-${n}-${i + 1}.png`
          mkdirSync(`fixtures/pieces/${s.id}`, { recursive: true })
          writeFileSync(`fixtures/pieces/${s.id}/${piece}`, Buffer.from(png, 'base64'))
          pieces.push({
            file: piece,
            from: file.replace('.png', ''),
            at: [x / size[0], y / size[1], width / size[0], height / size[1]].map((v) => Number(v.toFixed(5))),
          })
        }
      }
    }
    await page.close()
  }
  return files
}
for (const s of samples) if (s.folding) await draw(s, s.folding, `fixtures/folding/${s.id}`)
for (const s of process.argv.includes('--folding') ? [] : samples) {
  const folder = `fixtures/samples/${s.id}`
  pieces.length = 0
  const files = ['logo.png', ...(await draw(s, s.sets, folder))]
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${s.logo}`)
  await page.screenshot({ path: `${folder}/logo.png`, omitBackground: true })
  await page.close()
  const { name, tagline, types, brand, texts } = s
  writeFileSync(
    `${folder}/sample.json`,
    `${JSON.stringify({ name, tagline, types, brand, files, pieces, texts: texts.map(([headline, subline]) => ({ headline, subline })) }, null, 2)}\n`,
  )
}
await browser.close()
