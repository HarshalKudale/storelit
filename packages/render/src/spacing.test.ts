/** Nothing goes through anything: films, with every device that can be chosen in them. Others are in `spacing.*.test.ts`. */
import { films, parseFilm, stories } from '@storelit/films'
import { screenOf } from '@storelit/schema'
import { expect, it } from 'vitest'
import { touchesIn } from './spacing'
import { nothingTouches } from './spacing.casts'

nothingTouches([...films, ...stories].filter((f) => !f.otherScreen && f.id !== 'fold-open'))
it('finds what does: open foldables where three phones were', () => {
  const trio = films.find((f) => f.id === 'trio')!
  const devices = trio.devices.map((d, i) => ({ ...d, device: 'iphone-duo-open', slot: `inner.${i + 1}` }))
  const film = parseFilm({ ...trio, devices })
  const found = touchesIn(film, Object.fromEntries(devices.map((d) => [d.id, screenOf('iphone-duo-open')])))
  expect(found.map((t) => [t.device, t.other])).toEqual([
    ['first', 'second'],
    ['second', 'third'],
  ])
  for (const t of found) expect(t.deep).toBeGreaterThan(0.2)
})
