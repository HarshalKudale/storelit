import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const styles = ['dusk'].map(
  (id) =>
    JSON.parse(readFileSync(`packages/templates/styles/${id}.json`, 'utf8')) as {
      layouts: { id: string; role: string }[]
    },
)

const sizes = { shot: [1280, 800], icon: [128, 128], tile: [440, 280], marquee: [1400, 560] } as const
const normal = {
  headline: 'Find any tab in a second',
  subline: 'Search, group and close tabs from one place.',
  name: 'Sample App',
  tagline: 'Keeps your tabs in order',
  shot: 'light',
  primary: '#4b3fd1',
  accent: '#e0567a',
}
const cases = {
  normal,
  'long-headline': { ...normal, headline: 'Find any open tab in a second, even across many windows' },
  'white-on-light': { ...normal, name: 'Ox', shot: 'white', primary: '#ffe9a8', accent: '#bfe8ff' },
  'dark-on-dark': { ...normal, shot: 'dark', primary: '#101018', accent: '#1c1430' },
}

for (const layout of styles.flatMap((s) => s.layouts)) {
  const [width, height] =
    sizes[layout.id === 'tile' || layout.id === 'marquee' ? layout.id : layout.role === 'icon' ? 'icon' : 'shot']
  for (const [name, content] of Object.entries(cases)) {
    test(`${layout.id} ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/harness.html')
      await page.waitForFunction(() => 'renderCase' in window)
      const report = await page.evaluate(
        (c) =>
          (
            window as unknown as { renderCase(c: unknown): Promise<{ errors: string[]; warnings: string[] }> }
          ).renderCase(c),
        { ...content, layout: layout.id, width, height },
      )
      expect(report.errors).toEqual([])
      expect(report.warnings).toEqual([])
      await expect(page.locator('canvas')).toHaveScreenshot(`${layout.id}-${name}.png`)
    })
  }
}
