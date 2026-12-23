import { productTypes } from '@storelit/kits'

export function TypePicker({ types, onChange }: { types: string[]; onChange(types: string[]): void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-semibold">Kind of product</legend>
      {productTypes.map((t) => (
        <label key={t.id} className="card flex cursor-pointer items-center gap-3 has-checked:border-pick">
          <input
            type="checkbox"
            checked={types.includes(t.id)}
            onChange={(e) => onChange(e.target.checked ? [...types, t.id] : types.filter((x) => x !== t.id))}
          />
          <span className="font-semibold">{t.label}</span>
        </label>
      ))}
    </fieldset>
  )
}
