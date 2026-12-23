import { kitsFor } from '@assetkit/kits'
import { templatesFor } from '@assetkit/templates'
import { useStore } from '../store'
import { useUndoKeys } from './parts'

export function Kits() {
  useUndoKeys()
  const product = useStore((s) => s.product)!
  const mine = useStore((s) => s.mine) ?? []
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">{product.name}'s kits</h1>
        <p className="mt-2 text-sm text-dim">
          Only the stores you ship to.{' '}
          <a className="underline" href={`#/p/${product.id}/project`}>
            Change the kind of product
          </a>
        </p>
      </div>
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
