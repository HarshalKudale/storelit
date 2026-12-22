// Draws the sample products in fixtures/samples/. The products are invented and drawn by us, so they can be committed.
// Run: node scripts/make-samples.ts
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { samples } from './samples/index.ts'

const font = readFileSync(
  'apps/web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
).toString('base64')
const base = `@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}html,body{height:100%;overflow:hidden}
body{font-family:Inter;-webkit-font-smoothing:antialiased;position:relative}i{font-style:normal;display:block}`

const browser = await chromium.launch()
for (const s of samples) {
  const folder = `fixtures/samples/${s.id}`
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  const files: string[] = ['logo.png']
  for (const set of s.sets) {
    const page = await browser.newPage({
      viewport: { width: set.width, height: set.height },
      deviceScaleFactor: set.scale,
    })
    let n = 0
    for (const [name, html] of Object.entries(set.screens)) {
      await page.setContent(
        `<style>${base}${s.css}</style><body class="${set.prefix === 'tablet' ? 'pad' : ''}">${html}</body>`,
      )
      await page.evaluate(() => document.fonts.ready)
      const file = `${set.prefix}-${++n}-${name}.png`
      await page.screenshot({ path: `${folder}/${file}` })
      files.push(file)
    }
    await page.close()
  }
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${s.logo}`)
  await page.screenshot({ path: `${folder}/logo.png`, omitBackground: true })
  await page.close()
  const { name, tagline, types, brand, texts } = s
  writeFileSync(
    `${folder}/sample.json`,
    `${JSON.stringify({ name, tagline, types, brand, files, texts: texts.map(([headline, subline]) => ({ headline, subline })) }, null, 2)}\n`,
  )
}
await browser.close()
