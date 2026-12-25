/** The words of a film that has some, scene by scene. What is written here stands in this film alone. */
import { type FilmChanges, inFilm, type PlannedFilm, slotIn, WORD_RULES } from '@storelit/core'
import { type Film, type Shot, startsOf } from '@storelit/films'
import { FONT_IDS, FONTS, fontId } from '@storelit/templates/fonts'
import { Section } from './parts'
import type { Change } from './Staged'

const PARTS = { title: 'Title', line: 'Line below' } as const
const without = <T,>(all: Record<string, T>, key: string) => {
  const { [key]: _, ...rest } = all
  return rest
}

export function FilmWords({
  film,
  planned,
  doc,
  change,
  show,
}: {
  film: Film
  planned: PlannedFilm
  doc: FilmChanges
  change: Change
  /** Shows the film at a second, so that one sees what one writes. */
  show(second: number): void
}) {
  const { film: made, say = {} } = planned.job
  const starts = startsOf(made)
  /** Every scene there is something for, also one whose words are left out. */
  const shots = film.shots.flatMap((own): { own: Shot; name: string; second?: number }[] => {
    const nth = made.shots.findIndex((s) => s.id === own.id)
    const shot = made.shots[nth]
    // Words have come and not gone yet.
    const second = shot && starts[nth]! + shot.seconds * 0.75
    const about = [own.words?.title, own.words?.line].includes('headline')
    if (about && !shot) return []
    const asset = about && shot ? planned.media[slotIn(made, shot) ?? ''] : undefined
    const name = asset?.name ?? (own === film.shots[0] ? 'Opening' : own === film.shots.at(-1) ? 'End' : own.id)
    return own.words ? [{ own, name, ...(second === undefined ? {} : { second }) }] : []
  })
  return (
    <Section title="Words">
      <p className="text-[11px] text-dim">
        They come from the project and its captures. What you write here stands in this film alone.
      </p>
      {planned.issues
        .filter((i) => WORD_RULES.includes(i.rule))
        .map((i) => (
          <p key={i.message} className="text-[11px] text-warn">
            {i.message}
          </p>
        ))}
      {shots.map(({ own, name, second }) => (
        <fieldset key={own.id} data-words={own.id} className="space-y-1 rounded bg-head p-1.5">
          <legend className="sr-only">{name}</legend>
          <b className="block truncate text-[11px]">{name}</b>
          {(['title', 'line'] as const).map((part) => {
            if (!own.words?.[part]) return null
            const key = inFilm(film, `${part}.${own.id}`)
            const written = doc.words?.[key]
            return (
              <div key={part}>
                <textarea
                  aria-label={`${PARTS[part]}, ${name}`}
                  rows={part === 'title' ? 2 : 1}
                  className="field resize-none py-0.5 text-xs [field-sizing:content]"
                  placeholder={`${PARTS[part]}: none`}
                  value={written ?? say[own.id]?.[part] ?? ''}
                  onFocus={() => second !== undefined && show(second)}
                  onChange={(e) => {
                    const words = e.target.value.replace(/\n/g, ' ')
                    change((d) => ({ ...d, words: { ...d.words, [key]: words } }), key)
                  }}
                />
                {written !== undefined && (
                  <button
                    type="button"
                    className="cursor-pointer text-[11px] underline"
                    onClick={() => change((d) => ({ ...d, words: without(d.words ?? {}, key) }))}
                  >
                    Automatic
                  </button>
                )}
              </div>
            )
          })}
        </fieldset>
      ))}
      <label className="block text-[11px] text-dim">
        Font
        <select
          aria-label="Font"
          className="field mt-0.5 py-0.5 text-xs"
          value={fontId(made.type?.font ?? 'inter')}
          onChange={(e) => change((d) => ({ ...d, fonts: { ...d.fonts, [film.id]: e.target.value } }))}
        >
          {FONT_IDS.map((id) => (
            <option key={id} value={id}>
              {FONTS[id].name}
            </option>
          ))}
        </select>
      </label>
    </Section>
  )
}
