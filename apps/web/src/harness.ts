/** Renders one layout with drawn-in-code content, for image snapshot tests. */

import { FONT_FAMILY, render } from '@assetkit/render'
import { styleById } from '@assetkit/templates'
import latin from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'

export interface Case {
  layout: string
  width: number
  height: number
  headline: string
  subline: string
  name: string
  tagline: string
  shot: 'light' | 'dark' | 'white'
  primary: string
  accent: string
}

async function shot(kind: Case['shot']) {
  const c = new OffscreenCanvas(1280, 800)
  const g = c.getContext('2d')!
  const [bg, card, line] =
    kind === 'dark'
      ? ['#14121c', '#221f30', '#4a4566']
      : kind === 'white'
        ? ['#ffffff', '#ffffff', '#e4e4e4']
        : ['#f1f0f5', '#ffffff', '#c9c6d8']
  g.fillStyle = bg!
  g.fillRect(0, 0, 1280, 800)
  for (let i = 0; i < 3; i++) {
    g.fillStyle = card!
    g.fillRect(80, 60 + i * 240, 1120, 200)
    g.fillStyle = line!
    g.fillRect(120, 100 + i * 240, 420, 28)
    g.fillRect(120, 150 + i * 240, 900, 18)
    g.fillRect(120, 190 + i * 240, 760, 18)
  }
  return createImageBitmap(c)
}

async function logo() {
  const c = new OffscreenCanvas(512, 512)
  const g = c.getContext('2d')!
  g.fillStyle = '#e0567a'
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(256, 256, 130, 0, Math.PI * 2)
  g.fill()
  return createImageBitmap(c)
}

const face = new FontFace(FONT_FAMILY, `url(${latin})`, { weight: '100 900' })

async function renderCase(c: Case) {
  await face.load()
  document.fonts.add(face)
  const layout = styleById('dusk').layouts.find((l) => l.id === c.layout)!
  const { bitmap, report } = await render(
    layout,
    { text: c, brand: c, focus: { x: 0.5, y: 0.5 }, images: { screenshot: await shot(c.shot), logo: await logo() } },
    { width: c.width, height: c.height, scale: 1, timeMs: 0 },
  )
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
  canvas.style.display = 'block'
  document.body.style.margin = '0'
  document.body.replaceChildren(canvas)
  return report
}

Object.assign(window, { renderCase })
