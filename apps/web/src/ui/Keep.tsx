import {
  type FilmChanges,
  isChanged,
  savedFilm,
  savedTemplate,
  titleOf,
  withFilmKept,
  withoutChanges,
  withoutFilmChanges,
  withPlacesOf,
} from '@storelit/core'
import type { Film } from '@storelit/films'
import { type Kit, MOCKUPS } from '@storelit/kits'
import type { KitDocument } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { useState } from 'react'
import { useStore } from '../store'

/** The id of something the user saves: readable in a folder, and never one that is taken. */
function newId(title: string) {
  const word = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return ['my', word, crypto.randomUUID().slice(0, 8)].filter(Boolean).join('-')
}

/** What can be done with what is on show: keep it as one's own, or go back to how it came. */
function Keep({
  what,
  name,
  changed,
  own,
  keeps,
  saveAs,
  update,
  rename,
  discard,
  remove,
}: {
  what: 'template' | 'film' | 'mockup'
  name: string
  changed: boolean
  own: boolean
  /** What is kept, and what is not. */
  keeps: string
  saveAs(title: string): Promise<void>
  update(): Promise<void>
  rename(title: string): Promise<void>
  discard(): void
  remove(): Promise<void>
}) {
  const [asked, setAsked] = useState<{ to: 'save' | 'rename'; title: string } | null>(null)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
      setAsked(null)
      setSure(false)
    } catch (e) {
      useStore.getState().fail(e)
    }
    setBusy(false)
  }
  const title = asked?.title.trim()
  return (
    <section aria-label={`Current ${what}`} className="space-y-2 border-b border-edge p-2.5 text-xs">
      <p>
        <b>{name}</b>
        <span className="text-dim">{changed ? ' · changed' : own ? ' · yours' : ''}</span>
      </p>
      {asked === null ? (
        <div className="flex flex-wrap gap-1">
          <button type="button" className="btn" onClick={() => setAsked({ to: 'save', title: `${name} copy` })}>
            Save as new {what}…
          </button>
          {own && changed && (
            <button type="button" className="btn" disabled={busy} onClick={() => run(update)}>
              Update {what}
            </button>
          )}
          {changed && (
            <button type="button" className="btn" onClick={discard}>
              Discard changes
            </button>
          )}
          {own && (
            <>
              <button type="button" className="btn" onClick={() => setAsked({ to: 'rename', title: name })}>
                Rename…
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onBlur={() => setSure(false)}
                onClick={() => (sure ? run(remove) : setSure(true))}
              >
                {sure ? 'Delete for good?' : 'Delete'}
              </button>
            </>
          )}
        </div>
      ) : (
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (title && !busy) void run(() => (asked.to === 'save' ? saveAs(title) : rename(title)))
          }}
        >
          <input
            type="text"
            aria-label={`${what[0]!.toUpperCase()}${what.slice(1)} name`}
            className="field text-xs"
            maxLength={60}
            // biome-ignore lint/a11y/noAutofocus: the field appears because the user asked for it
            autoFocus
            value={asked.title}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setAsked({ ...asked, title: e.target.value })}
          />
          <p className="text-[11px] text-dim">{asked.to === 'save' ? keeps : 'It is renamed in every product.'}</p>
          <div className="flex gap-1">
            <button type="submit" className="btn btn-go" disabled={busy || !title}>
              {asked.to === 'save' ? `Save ${what}` : 'Rename'}
            </button>
            <button type="button" className="btn" onClick={() => setAsked(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

/** Undo would put the same changes on top of what now holds them. */
const forgetSteps = () => useStore.setState({ past: [], future: [] })

export function KeepTemplate({
  kit,
  template,
  doc,
  own,
  changed = isChanged(doc, template.id),
  change,
  onSaved,
  onGone,
}: {
  kit: Kit
  template: Template
  doc: KitDocument
  own: boolean
  /** Said by whoever knows it better. On its own page a preset always has a device, which is no change. */
  changed?: boolean
  change(patch: (d: KitDocument) => KitDocument, merge?: string, saved?: Template): void
  /** Hears of a new one, and that this one is deleted. */
  onSaved?(id: string): void
  onGone?(): void
}) {
  const { saveTemplate, renameTemplate, deleteTemplate } = useStore.getState()
  return (
    <Keep
      key={template.id}
      what={kit.id === MOCKUPS.id ? 'mockup' : 'template'}
      name={kit.id === MOCKUPS.id ? titleOf(template) : template.name}
      changed={changed}
      own={own}
      keeps="Keeps layout, colours and fonts. Your words and screenshots stay here."
      saveAs={async (name) => {
        const id = newId(name)
        const saved = savedTemplate(kit, template, doc, { id, name })
        await saveTemplate(saved)
        // The changes now live in the new template, so the old one goes back to how it came.
        change(
          (d) => {
            const kept = kit.id === MOCKUPS.id ? withPlacesOf(d, template, id) : d
            return { ...withoutChanges(kept, template), templateId: id }
          },
          undefined,
          saved,
        )
        onSaved?.(id)
      }}
      update={async () => {
        await saveTemplate(savedTemplate(kit, template, doc, template))
        change((d) => withoutChanges(d, template))
        forgetSteps()
      }}
      rename={(name) => renameTemplate(template, name)}
      discard={() => change((d) => withoutChanges(d, template))}
      remove={async () => {
        onGone?.()
        await deleteTemplate(template)
      }}
    />
  )
}

export function KeepFilm({
  film,
  doc,
  own,
  changed,
  change,
  settled = async () => doc,
  onSaved,
  onGone,
}: {
  film: Film
  doc: FilmChanges
  own: boolean
  changed: boolean
  /** The changes as they are drawn, with nothing left in them that had to go back. */
  settled?(): Promise<FilmChanges>
  change(patch: (d: FilmChanges) => FilmChanges, merge?: string, saved?: Film): void
  onSaved(id: string): void
  onGone(): void
}) {
  const { saveFilm, renameFilm, deleteFilm } = useStore.getState()
  const brand = useStore((s) => s.product!.brand)
  return (
    <Keep
      key={film.id}
      what={film.kit ? 'mockup' : 'film'}
      name={titleOf(film)}
      changed={changed}
      own={own}
      keeps={
        film.type
          ? 'Keeps camera, light, colours, letters and devices. Your words, recordings and screenshots stay here.'
          : 'Keeps camera, light, colours and devices. Your recordings and screenshots stay here.'
      }
      saveAs={async (name) => {
        const id = newId(name)
        const saved = savedFilm(film, await settled(), { id, name }, brand)
        await saveFilm(saved)
        change((d) => withFilmKept(d, film, { id }), undefined, saved)
        onSaved(id)
      }}
      update={async () => {
        await saveFilm(savedFilm(film, await settled(), film, brand))
        change((d) => withFilmKept(d, film, film))
        forgetSteps()
      }}
      rename={(name) => renameFilm(film, name)}
      discard={() => change((d) => withoutFilmChanges(d, film))}
      remove={async () => {
        onGone()
        await deleteFilm(film)
      }}
    />
  )
}
