/** One device for all pictures of a kind: every iPhone picture, every tablet picture, and so on. */
import { choicesFor, inCommon, mockupOnOther, onOther, type Plan, placedIn, withDevices } from '@storelit/core'
import type { Kit } from '@storelit/kits'
import { type DeviceId, type KitDocument, type Product, SCREENS, type Shape } from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { DeviceSelect, Folding, ScreenChoice } from './Devices'

const NAMES: Record<Shape, string> = {
  phone: 'Phone pictures',
  tablet: 'Tablet pictures',
  desktop: 'Computer pictures',
  cover: 'Outer screen pictures',
  inner: 'Inner screen pictures',
}

export function KitDevices({
  product,
  kit,
  template,
  doc,
  planned,
  change,
}: {
  product: Product
  kit: Kit
  template: Template
  doc: KitDocument
  planned: Plan
  change(patch: (d: KitDocument) => KitDocument, merge?: string): void
}) {
  const placed = placedIn(product, kit, template, doc, planned)
  const other = onOther(template, templatesFor(kit.id))
  const edits = doc.layers[template.id] ?? {}
  return SCREENS.map((kind) => {
    const own = placed.filter((p) => p.kind === kind)
    if (!own.length) return null
    const { device, fold } = inCommon(own)
    // A mockup may hold a laptop beside a window: those are changed one by one.
    const ids = choicesFor(kit, own[0]!).filter((id) => own.every((p) => choicesFor(kit, p).includes(id)))
    const chosen = own.some((p) => edits[p.key]?.device)
    const set = (to: { device?: DeviceId | null; fold?: number }, merge?: string) =>
      change((d) => withDevices(product, kit, template, d, kind, to), merge)
    return (
      <div key={kind} className="space-y-1.5 text-[11px] text-[#c4c4c4]">
        <span className="block">{NAMES[kind]}</span>
        {other && (
          <ScreenChoice device={own[0]!.own} onOther={() => change((d) => mockupOnOther(d, template, other))} />
        )}
        {ids.length > 0 && (
          <DeviceSelect
            label={`Device in ${NAMES[kind].toLowerCase()}`}
            ids={ids}
            value={chosen ? (device ?? 'mixed') : 'own'}
            onChange={(id) => id !== 'mixed' && set({ device: id === 'own' ? null : (id as DeviceId) })}
          >
            <option value="own">From the template</option>
            {chosen && !device && <option value="mixed">Several devices</option>}
          </DeviceSelect>
        )}
        {device && (
          <Folding
            of={NAMES[kind].toLowerCase()}
            device={device}
            fold={fold}
            onFold={(degrees) => set({ fold: degrees }, `fold-${kind}`)}
          />
        )}
      </div>
    )
  })
}
