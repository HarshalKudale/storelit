// Gives every Play template its tablet pictures: a plain screenshot on the template's own grounds and shapes, since Google
// wants no words and no devices on them. Upright ones come from the template's phone pictures, sideways ones from the
// Firefox template of the same name, whose pictures are wide.
// Run: node scripts/tablet-scenes.ts
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Layer, Scene, Template } from '../packages/templates/src/schema.ts'

const data = 'packages/templates/data'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Template
const COUNT = 8
const round = (v: number) => Number(v.toFixed(4))

function scenes(from: Scene[], radius: number, wide: boolean): Scene[] {
  // A spread's shapes run across two pictures, so they mean nothing on one.
  const single = from.filter((s) => (s.span ?? 1) === 1)
  return Array.from({ length: COUNT }, (_, i) => {
    const source = single[i % single.length]!
    const shapes = source.layers
      .filter((l) => l.type === 'shape')
      .map((l) => {
        if (!wide || l.shape !== 'ellipse') return l
        // Drawn for 16:10, shown in 16:9, where a circle has to stay one.
        const w = l.w * (1.6 / (16 / 9))
        return { ...l, w: round(w), x: round(l.x + (l.w - w) / 2) }
      })
    const box = wide ? { x: 0.08, y: 0.08, w: 0.84, h: 0.84 } : { x: 0.07, y: 0.05, w: 0.86, h: 0.9 }
    const screen = {
      id: 'screen',
      type: 'screen',
      slot: `screen.${i + 1}`,
      ...box,
      frame: 'plain',
      // Phone corners would eat into a tablet's picture.
      round: round(Math.min(1, 0.02 / Math.max(radius, 0.001))),
    } as unknown as Layer
    return {
      id: `s${i + 1}`,
      ...(source.ground ? { ground: source.ground } : {}),
      layers: [...shapes, screen],
    } as Scene
  })
}

for (const file of readdirSync(`${data}/play-store`)) {
  const path = `${data}/play-store/${file}`
  const template = read(path)
  const namesake = `${data}/firefox-addons/${file}`
  const phone = template.artifacts.phone!
  template.artifacts.tablet = scenes(phone, template.theme.radius, false)
  template.artifacts['tablet-wide'] = existsSync(namesake)
    ? scenes(read(namesake).artifacts.screenshot!, template.theme.radius, true)
    : scenes(phone, template.theme.radius, true)
  writeFileSync(path, `${JSON.stringify(template, null, 1)}\n`)
}
