import { type Film, stories } from '@storelit/films'
import type { Rgb } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import { boundsOf, inksOn, lostOn, plateFor, plateRound, wordsAt } from './words'

const orange: Rgb = [255, 106, 43]
const navy: Rgb = [31, 42, 68]
const yellow: Rgb = [255, 217, 90]

describe('a logo without a ground of its own', () => {
  it('stands as it is where all of it is seen', () => {
    expect(plateFor([orange, navy], '#ffffff')).toBeUndefined()
    expect(plateFor([yellow, orange], '#101312')).toBeUndefined()
  })
  it('gets a plate where a part of it would vanish', () => {
    // A blue pencil over a yellow line: on blue only the line would be left.
    const pencil = [navy, navy, yellow, orange]
    expect(lostOn(pencil, '#1f2a44')).toBe(0.5)
    expect(plateFor(pencil, '#1f2a44')).toBe('#ffffff')
    expect(plateFor([[255, 255, 255]], '#ffffff')).toBe('#16161a')
  })
  it('needs none where its own ground goes over into the film’s, and one where only a part of it does', () => {
    const icon = [orange, orange, orange, navy]
    expect(plateFor(icon, '#ff6a2b', [orange, orange, orange])).toBeUndefined()
    expect(plateFor(icon, '#1f2a44', [orange, orange, orange])).toBeUndefined()
    expect(plateFor([navy, navy, yellow, yellow], '#1f2a44', [navy, yellow, navy, yellow])).toBe('#ffffff')
  })
  it('gets a square one, unless it is a long name', () => {
    expect(plateRound({ x: 10, y: 0, w: 80, h: 100 })).toEqual({ x: 0, y: 0, w: 100, h: 100 })
    expect(plateRound({ x: 0, y: 0, w: 400, h: 100 })).toEqual({ x: 0, y: 0, w: 400, h: 100 })
  })
})

describe('a logo with empty margins', () => {
  it('is cut to what is seen of it', () => {
    const [w, h] = [6, 5]
    const alpha = new Uint8Array(w * h)
    for (const [x, y] of [
      [2, 1],
      [3, 1],
      [2, 2],
      [4, 3],
    ] as const)
      alpha[y * w + x] = 255
    // A shadow that nobody sees does not count.
    alpha[0] = 9
    expect(boundsOf(alpha, w, h)).toEqual({ x: 2, y: 1, w: 3, h: 3 })
    expect(boundsOf(new Uint8Array(w * h).fill(255), w, h)).toEqual({ x: 0, y: 0, w, h })
    expect(boundsOf(new Uint8Array(w * h), w, h)).toEqual({ x: 0, y: 0, w, h })
  })
})

describe('words over a film', () => {
  const film = stories.find((s) => s.id === 'poster')!
  it('take a colour that is clear on the scene they stand on', () => {
    const colours = film.shots.map((s) => inksOn(film, s))
    for (const { ground, title } of colours) expect(title).not.toBe(ground)
    expect(new Set(colours.map((c) => c.ground)).size).toBe(3)
  })
  it('come after their time, and are gone before the scene ends where it says so', () => {
    const story = stories.find((s) => s.id === 'story') as Film
    const [open] = story.shots
    const { after, before } = open!.words!
    expect(wordsAt(story, after - 0.01).words).toBeUndefined()
    expect(wordsAt(story, after + 0.1).words).toMatchObject({ out: 0 })
    expect(wordsAt(story, open!.seconds - before! - 0.05).words!.out).toBeGreaterThan(0)
    expect(wordsAt(story, open!.seconds - before! + 0.01)).toEqual({ shot: open })
  })
})
