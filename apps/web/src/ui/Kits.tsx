import { kitsFor } from '@assetkit/kits'
import { templatesFor } from '@assetkit/templates'
import { useStore } from '../store'
import { useUndoKeys } from './parts'
import { TypePicker } from './TypePicker'

export function Kits() {
  useUndoKeys()
  const product = useStore((s) => s.product)!
  const mine = useStore((s) => s.mine) ?? []
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">{product.name}'s kits</h1>
        <p className="mt-2 text-sm text-dim">Only the stores you ship to.</p>
      </div>
      <details className="card">
        <summary className="cursor-pointer text-sm font-semibold">Change the kind of product</summary>
        <div className="mt-3 max-w-sm">
          <TypePicker
            types={product.types}
            onChange={(types) => useStore.getState().update((p) => ({ ...p, types }))}
          />
        </div>
      </details>
      <div className="grid gap-4 md:grid-cols-3">
        {kitsFor(product.types).map((kit) => {
          const count = templatesFor(kit.id).length + templatesFor(kit.id, mine).length
          return (
            <section key={kit.id} className="card flex flex-col gap-3 p-5">
              <h2 className="text-lg font-bold">{kit.name}</h2>
              <p className="text-xs text-dim">
                {count} template{count === 1 ? '' : 's'} · rules checked {kit.artifacts[0]!.checkedOn}
              </p>
              <ul className="text-xs">
                {kit.artifacts.map((a) => (
                  <li key={a.id} className="flex justify-between gap-3 border-b border-edge py-2">
                    <span>{a.label}</span>
                    <span className="text-dim">
                      {a.size.width}×{a.size.height}
                    </span>
                  </li>
                ))}
              </ul>
              <a
                className="btn btn-go mt-auto py-2"
                href={`#/p/${product.id}/kit/${kit.id}`}
                aria-label={`Open ${kit.name} kit`}
              >
                Open kit
              </a>
            </section>
          )
        })}
      </div>
    </div>
  )
}
