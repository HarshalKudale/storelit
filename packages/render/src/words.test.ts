import { type Film, stories } from '@storelit/films'
import type { Rgb } from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import { inksOn, lostOn, plateFor, wordsAt } from './words'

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
