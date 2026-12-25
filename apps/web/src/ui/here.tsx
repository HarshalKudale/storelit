/** What the parts of the editor show and change: a whole project, or one preset of it on one device. */
import { type At, inside, laidOut, type Made, type Own, outside } from '@storelit/core'
import type { Film } from '@storelit/films'
import type { Product } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { useStore } from '../store'

interface Here {
  product: Product
  /** The same as it is at this moment, for whoever waited for something. */
  now(): Product | null
  /** `merge` joins rapid changes of one control into a single undo step. `saved` is a preset that was made from this one. */
  update(change: (p: Product) => Product, merge?: string, saved?: Made): void
}
const Place = createContext<Here | null>(null)

/** Everything in it sees the project as it is on the device of an address, and changes nothing on any other. */
export function OnDevice({ at, children }: { at: At; children: ReactNode }) {
  const raw = useStore((s) => s.product)!
  const here = useMemo((): Here => {
    const seen = (p: Product) => inside(p, laidOut(p, at))
    return {
      product: seen(raw),
      now: () => {
        const { product } = useStore.getState()
        return product && seen(product)
      },
      update: (change, merge, saved) =>
        useStore.getState().update((p) => {
          const there = laidOut(p, at)
          return outside(p, there, change(inside(p, there)), saved)
        }, merge),
    }
  }, [raw, at])
  return <Place.Provider value={here}>{children}</Place.Provider>
}

export function useHere(): Here {
  const at = useContext(Place)
  const product = useStore((s) => s.product)!
  return at ?? { product, now: () => useStore.getState().product, update: useStore.getState().update }
}

const NO_TEMPLATES: Template[] = []
/** What the user added to our presets. */
export function useOwn(): Own {
  const templates = useStore((s) => s.mine) ?? NO_TEMPLATES
  const all = useStore((s) => s.myFilms)
  return useMemo(
    () => ({ templates, films: all.filter((f: Film) => !f.kit), scenes: all.filter((f: Film) => f.kit) }),
    [templates, all],
  )
}
