/** One device for all pictures of a kind: every iPhone picture, every tablet picture, and so on. */
import { devicesFor, inCommon, type Plan, placedIn, withDevices } from '@storelit/core'
import type { Kit } from '@storelit/kits'
import { type DeviceId, type KitDocument, type Product, SCREENS, type Shape } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { DeviceSelect, Folding } from './Devices'

const NAMES: Record<Shape, string> = {
  phone: 'Phone',
  tablet: 'Tablet',
  desktop: 'Computer',
  cover: 'Foldable, outer',
  inner: 'Foldable, inner',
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
  const placed = placedIn(planned)
  const edits = doc.layers[template.id] ?? {}
  return SCREENS.map((kind) => {
    const own = placed.filter((p) => p.kind === kind)
    if (!own.length) return null
    const { device, fold } = inCommon(own)
    const chosen = own.some((p) => edits[p.key]?.device)
    const set = (to: { device?: DeviceId | null; fold?: number }, merge?: string) =>
      change((d) => withDevices(product, kit, template, d, kind, to), merge)
    return (
      <div key={kind} className="space-y-1.5 text-[11px] text-[#c4c4c4]">
        <span className="block">{NAMES[kind]} pictures</span>
        <DeviceSelect
          label={`Device in ${NAMES[kind].toLowerCase()} pictures`}
          ids={devicesFor(kit)}
          value={chosen ? (device ?? 'mixed') : 'own'}
          wide={kind !== 'phone' && kind !== 'cover'}
          onChange={(id) => id !== 'mixed' && set({ device: id === 'own' ? null : (id as DeviceId) })}
        >
          <option value="own">From the template</option>
          {chosen && !device && <option value="mixed">Several devices</option>}
        </DeviceSelect>
        {device && (
          <Folding
            of={`${NAMES[kind].toLowerCase()} pictures`}
            device={device}
            fold={fold}
            onDevice={(id) => set({ device: id })}
            onFold={(degrees) => set({ fold: degrees }, `fold-${kind}`)}
          />
        )}
      </div>
    )
  })
}
