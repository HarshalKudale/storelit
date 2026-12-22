import { isChanged, savedTemplate, withoutChanges, withPlacesOf } from '@assetkit/core'
import { type Kit, MOCKUPS } from '@assetkit/kits'
import type { KitDocument } from '@assetkit/schema'
import type { Template } from '@assetkit/templates'
import { useState } from 'react'
import { useStore } from '../store'

/** What can be done with the layout on the canvas: keep it as a template, or go back. */
export function MyTemplates({
  kit,
  template,
  doc,
  own,
  change,
}: {
  kit: Kit
  template: Template
  doc: KitDocument
  own: boolean
  change(patch: (d: KitDocument) => KitDocument): void
}) {
  const { saveTemplate, deleteTemplate, fail } = useStore.getState()
  const [name, setName] = useState<string | null>(null)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const changed = isChanged(doc, template.id)

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
      setName(null)
      setSure(false)
    } catch (e) {
      fail(e)
    }
    setBusy(false)
  }
  const saveNew = () =>
    run(async () => {
      const title = name!.trim()
      const word = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40)
      const id = ['my', word, crypto.randomUUID().slice(0, 8)].filter(Boolean).join('-')
      await saveTemplate(savedTemplate(kit, template, doc, { id, name: title }))
      // The changes now live in the new template, so the old one goes back to how it came.
      change((d) => {
        const kept = kit.id === MOCKUPS.id ? withPlacesOf(d, template.id, id) : d
        return { ...withoutChanges(kept, template.id), templateId: id }
      })
    })
  const update = () =>
    run(async () => {
      await saveTemplate(savedTemplate(kit, template, doc, template))
      change((d) => withoutChanges(d, template.id))
      // Undo would put the same changes on top of the template that now holds them.
      useStore.setState({ past: [], future: [] })
    })

  return (
    <section aria-label="Current template" className="space-y-2 border-b border-edge p-2.5 text-xs">
      <p>
        <b>{template.name}</b>
        <span className="text-dim">{changed ? ' · changed' : own ? ' · yours' : ''}</span>
      </p>
      {name === null ? (
        <div className="flex flex-wrap gap-1">
          <button type="button" className="btn" onClick={() => setName(`${template.name} copy`)}>
            Save as new template…
          </button>
          {own && changed && (
            <button type="button" className="btn" disabled={busy} onClick={update}>
              Update template
            </button>
          )}
          {changed && (
            <button type="button" className="btn" onClick={() => change((d) => withoutChanges(d, template.id))}>
              Discard changes
            </button>
          )}
          {own && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onBlur={() => setSure(false)}
              onClick={() => (sure ? run(() => deleteTemplate(template)) : setSure(true))}
            >
              {sure ? 'Delete for good?' : 'Delete'}
            </button>
          )}
        </div>
      ) : (
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim() && !busy) void saveNew()
          }}
        >
          <input
            type="text"
            aria-label="Template name"
            className="field text-xs"
            maxLength={60}
            // biome-ignore lint/a11y/noAutofocus: the field appears because the user asked for it
            autoFocus
            value={name}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="text-[11px] text-dim">Keeps layout, colours and fonts. Your words and screenshots stay here.</p>
          <div className="flex gap-1">
            <button type="submit" className="btn btn-go" disabled={busy || !name.trim()}>
              Save template
            </button>
            <button type="button" className="btn" onClick={() => setName(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
