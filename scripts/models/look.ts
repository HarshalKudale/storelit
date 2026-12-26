// Draws devices from every side into out/devices/, to judge by eye.
// Run: node scripts/models/look.ts [device ...] [--sides=front,left,right,back,top,edge] [--pose=yaw,pitch,spin] [--fold=0-180] [--size=1200] [--crop=left,top,width,height] [--ground=#e9e9ec] [--body=#8e8880] [--blank] [--out=out/devices] [--port=4196]
// --crop keeps a part of the picture, each number from 0 to 1. --blank leaves the screens empty. STORELIT_BROWSER=/usr/bin/brave draws with the graphics card.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { DEVICE_IDS, DEVICES, type DeviceId, isWindow, shapeOf, stands } from '../../packages/schema/src/devices.ts'
import { readSample } from '../samples/read.ts'

const args = process.argv.slice(2)
const option = (name: string, other: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? other
const wanted = args.filter((a) => !a.startsWith('--'))
const port = Number(option('port', '4196'))
const out = option('out', 'out/devices')

/** Yaw, pitch and spin. Things on a desk are seen from a little above. */
const SIDES: Record<string, (desk: boolean) => [number, number, number]> = {
  front: () => [0, 0, 0],
  left: (desk) => (desk ? [32, -14, 0] : [38, 8, 0]),
  right: (desk) => (desk ? [-32, -14, 0] : [-38, 8, 0]),
  back: (desk) => (desk ? [205, -10, 0] : [180, 0, 0]),
  behind: (desk) => (desk ? [150, -16, 0] : [148, 14, 0]),
  top: (desk) => (desk ? [0, -52, 0] : [0, -58, 0]),
  edge: () => [84, 0, 0],
  under: () => [0, 72, 0],
}
const shot = (sample: string, kind: string, n: number) =>
  `/${readSample(sample).files.filter((f) => f.asset.name.startsWith(kind))[n]!.path}`
const CAPTURES = {
  phone: { apple: shot('halfpace', 'phone', 0), other: shot('loam', 'phone', 0) },
  tablet: { apple: shot('halfpace', 'tablet', 0), other: shot('halfpace', 'tablet', 1) },
  desktop: { apple: shot('penmark', 'desktop', 0), other: shot('penmark', 'desktop', 1) },
  cover: { apple: shot('halfpace', 'phone', 0), other: shot('loam', 'phone', 0) },
  inner: { apple: shot('halfpace', 'tablet', 0), other: shot('halfpace', 'tablet', 1) },
}
const numbers = (text: string) => text.split(',').map(Number)

const vite = await createServer({
  configFile: false,
  root: '.',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { entries: ['scripts/models/look.html'], force: true },
})
await vite.listen()
const own = process.env.STORELIT_BROWSER
const browser = await chromium.launch({
  executablePath: own,
  args: own
    ? ['--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-features=Vulkan']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  mkdirSync(out, { recursive: true })
  const crop = option('crop', '')
  const pose = option('pose', '')
  const fold = option('fold', '')
  const ids = (wanted.length ? wanted : DEVICE_IDS.filter((d) => !isWindow(d))) as DeviceId[]
  const queue = ids.flatMap((id) =>
    (pose ? ['pose'] : option('sides', 'front,left,back').split(',')).map((side) => ({ id, side })),
  )
  await Promise.all(
    Array.from({ length: Math.min(6, queue.length) }, async () => {
      const page = await browser.newPage()
      page.on('pageerror', (e) => console.error(e))
      page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
      await page.goto(`http://127.0.0.1:${port}/scripts/models/look.html`)
      await page.waitForFunction(() => 'look' in window, undefined, { timeout: 20000 })
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { id, side } = next
        const capture = args.includes('--blank')
          ? ''
          : CAPTURES[shapeOf(id)][DEVICES[id].of === 'apple' ? 'apple' : 'other']
        const data = await page.evaluate(
          (a) => (window as unknown as { look(...a: unknown[]): Promise<string> }).look(...a),
          [
            id,
            pose ? numbers(pose) : SIDES[side]!(stands(id)),
            Number(option('size', '1200')),
            capture,
            option('ground', '#e9e9ec'),
            option('body', ''),
            crop ? numbers(crop) : undefined,
            fold ? Number(fold) : undefined,
          ],
        )
        writeFileSync(`${out}/${id}-${side}${fold && `-${fold}`}.png`, Buffer.from(data, 'base64'))
      }
    }),
  )
} finally {
  await browser.close()
  await vite.close()
}
