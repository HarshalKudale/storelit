import type { Asset } from '@assetkit/schema'
import type { Layer, Theme } from '@assetkit/templates'

/** What a layer has besides its place, which is changed on the slide. */
export function LayerOptions({
  layer,
  name,
  theme,
  asset,
  edited,
  onColour,
  onWrite,
  onPick,
  onAssign,
  onReset,
}: {
  layer: Layer
  name: string
  theme: Theme
  asset: Asset | undefined
  edited: boolean
  onColour(hex: string): void
  onWrite(): void
  onPick(): void
  /** null leaves the place empty, undefined goes back to automatic. */
  onAssign(id: string | null | undefined): void
  onReset(): void
}) {
  const hex = (c: string) => (c.startsWith('#') ? c : theme[c as 'ground' | 'ink' | 'accent' | 'alt'])
  return (
    <>
      <b>{name}</b>
      {layer.type === 'text' && (
        <button type="button" className="btn" onClick={onWrite}>
          Edit words
        </button>
      )}
      {(layer.type === 'text' || layer.type === 'shape') && (
        <label className="flex items-center gap-1.5">
          <input
            type="color"
            className="h-5 w-6 border-0 bg-transparent p-0"
            value={hex(layer.color)}
            onChange={(e) => onColour(e.target.value)}
          />
          Colour
        </label>
      )}
      {layer.type === 'screen' && (
        <>
          <span className="max-w-48 truncate text-dim">{asset?.name ?? 'Empty'}</span>
          <button type="button" className="btn" onClick={onPick}>
            Change screenshot…
          </button>
          <button type="button" className="btn" onClick={() => onAssign(null)}>
            Leave empty
          </button>
          <button type="button" className="btn" onClick={() => onAssign(undefined)}>
            Automatic
          </button>
        </>
      )}
      <button type="button" className="btn ml-auto" disabled={!edited} onClick={onReset}>
        Reset layer
      </button>
    </>
  )
}
