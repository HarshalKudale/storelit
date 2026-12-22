import type { Platform } from '@assetkit/schema'
import { outputsFor, platforms } from '@assetkit/store-specs'
import { layoutsFor, styles } from '@assetkit/templates'

/** A platform can be chosen once some style has a layout for every one of its outputs. */
const supported = (id: Platform) =>
  outputsFor([id]).every(({ spec }) =>
    styles.some(
      (style) =>
        layoutsFor(style, {
          role: spec.role,
          ...spec.size,
          textAllowed: spec.textPolicy === 'allowed',
          forbid: spec.forbid,
        }).length > 0,
    ),
  )

export function PlatformPicker({ value, onChange }: { value: Platform[]; onChange(next: Platform[]): void }) {
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-1 text-sm font-medium">Where does it ship?</legend>
      {platforms.map((p) => {
        const ok = supported(p.id)
        return (
          <label key={p.id} className="btn has-checked:border-go has-checked:bg-go/10 has-disabled:opacity-40">
            <input
              type="checkbox"
              className="mr-2"
              disabled={!ok}
              checked={value.includes(p.id)}
              onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((v) => v !== p.id))}
            />
            {p.label}
            {!ok && <span className="ml-1 text-xs">(not yet)</span>}
          </label>
        )
      })}
    </fieldset>
  )
}
