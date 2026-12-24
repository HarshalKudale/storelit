import { readFileSync } from 'node:fs'
import { test as base, chromium, expect, type Page } from '@playwright/test'
import { transformWithOxc } from 'vite'

// Colours are made on the graphics card. Here the card is played by the processor, in a browser of its own.
const test = base.extend<object, { card: Page }>({
  card: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs from this.
    async ({}, use) => {
      const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] })
      const page = await browser.newPage()
      const file = 'packages/render/src/develop.ts'
      const { code } = await transformWithOxc(readFileSync(file, 'utf8'), file)
      await page.route('**/*', (route) =>
        route.request().url().endsWith('/develop.js')
          ? route.fulfill({ contentType: 'text/javascript', body: code })
          : route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
      )
      await page.goto('http://127.0.0.1:4199/')
      await use(page)
      await browser.close()
    },
    { scope: 'worker' },
  ],
})

/** The red of greys that were `light` before, each `times` pixels wide. */
const developed = (page: Page, light: number[], screen: boolean, times = 1) =>
  page.evaluate(
    async ({ light, screen, times }) => {
      const path = '/develop.js'
      const { createDeveloper } = await import(path)
      let adapter: GPUAdapter | null = null
      // A browser that has just started says no until its graphics are up.
      for (let tries = 0; !adapter && tries < 20; tries++) {
        if (tries) await new Promise((done) => setTimeout(done, 300))
        adapter = await navigator.gpu.requestAdapter()
      }
      const device = await adapter!.requestDevice()
      const [width, height] = [light.length, times]
      const four = (of: (x: number) => number) =>
        Array.from({ length: width * height * 4 }, (_, i) => (i % 4 === 3 ? 1 : of(Math.floor(i / 4) % width)))
      const picture = (of: (x: number) => number) => {
        // Half precision, as the tracer keeps it.
        const texture = device.createTexture({ size: [width, height], format: 'rgba16float', usage: 2 | 4 })
        const data = new Float16Array(four(of))
        device.queue.writeTexture({ texture }, data, { bytesPerRow: width * 8 }, [width, height])
        return texture
      }
      const clean = device.createBuffer({ size: width * height * 16, usage: 8 | 128 })
      device.queue.writeBuffer(clean, 0, new Float32Array(four((x) => (screen ? 0 : light[x]!))))
      const developer = createDeveloper(device)
      const { data } = await developer.develop({
        clean,
        raw: picture((x) => (screen ? light[x]! : 0)),
        surface: picture(() => (screen ? 0 : 0.5)),
      })
      developer.dispose()
      device.destroy()
      return Array.from(data as Uint8ClampedArray).filter((_, i) => i % 4 === 0)
    },
    { light, screen, times },
  )
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

test('every colour of a screen is exactly as captured', async ({ card }) => {
  const all = Array.from({ length: 256 }, (_, n) => n)
  const light = all.map((n) => linear(n / 255))
  expect(await developed(card, light, true)).toEqual(all)
})

test('bright light keeps its shape instead of being cut off', async ({ card }) => {
  const reds = await developed(card, [0.5, 0.8, 1, 2, 4], false)
  expect([...new Set(reds)].sort((a, b) => a - b)).toEqual(reds)
  expect(reds[0]).toBeGreaterThanOrEqual(187)
  expect(reds[0]).toBeLessThanOrEqual(189)
})

test('steps in dark slopes are hidden, the same way every time', async ({ card }) => {
  const slope = Array<number>(200).fill(linear(10.5 / 255))
  const once = await developed(card, slope, false, 100)
  expect(new Set(once)).toEqual(new Set([10, 11]))
  expect(once.reduce((s, v) => s + v, 0) / once.length).toBeCloseTo(10.5, 1)
  expect(await developed(card, slope, false, 100)).toEqual(once)
})
