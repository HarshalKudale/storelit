import type { Hinge } from '@storelit/core'
import { deviceOf } from '@storelit/render'
import { type Asset, type DeviceId, type LayerEdit, stands } from '@storelit/schema'
import type { Layer, Theme } from '@storelit/templates'
import { DeviceSelect, Folding } from './Devices'
import { anglesFor } from './view'

/** What a layer has besides its place, which is changed on the slide. */
export function LayerOptions({
  layer,
  name,
  theme,
  asset,
  edited,
  canPose,
  devices,
  hinge,
  bare,
  words,
  onPose,
  onFold,
  onColour,
  onWrite,
  onShare,
  onGoBack,
  onPick,
  onAssign,
  onReset,
}: {
  layer: Layer
  name: string
  theme: Theme
  asset: Asset | undefined
  edited: boolean
  /** Whether the store lets this picture show it as a solid thing. */
  canPose: boolean
  /** Devices that can stand here, in a store's pictures. Undefined in a mockup, whose address says the device. */
  devices: readonly DeviceId[] | undefined
  /** Of a folding phone in a mockup. */
  hinge: Hinge | undefined
  /** Device frames are switched off, so there is only an angle to choose. */
  bare: boolean
  /** Set where this kit has words of its own for a text. */
  words: { canShare: boolean; canGoBack: boolean } | undefined
  onPose(change: Pick<LayerEdit, 'pose' | 'device' | 'fold'>): void
  onFold(degrees: number): void
  onColour(hex: string): void
  onWrite(): void
  /** Puts the words on the screenshot they are about, for every kit. */
  onShare(): void
  /** Back to the words on the screenshot. */
  onGoBack(): void
  onPick(): void
  /** null leaves the place empty, undefined goes back to automatic. */
  onAssign(id: string | null | undefined): void
  onReset(): void
}) {
  const hex = (c: string) => (c.startsWith('#') ? c : theme[c as 'ground' | 'ink' | 'accent' | 'alt'])
  const ownColour =
    layer.type === 'logo' ? layer.plate : layer.type === 'text' || layer.type === 'shape' ? layer.color : undefined
  const pose = layer.type === 'screen' || layer.type === 'logo' ? layer.pose : undefined
  const device = deviceOf(layer)
  const angles = anglesFor(!!device && stands(device))
  const angle = pose && Object.keys(angles).find((k) => JSON.stringify(angles[k]) === JSON.stringify(pose))
  const choose = (id: string) => {
    if (id === 'flat') return onPose({ pose: null })
    if (id === 'tile') return onPose({ pose: anglesFor(false)['Turned left'] })
    const next = id as DeviceId
    // Keeps an angle the user chose, unless the new device cannot be seen well from it.
    const keep = pose && device && stands(device) === stands(next)
    // How far one phone was open says nothing about the next.
    onPose({ device: next, pose: keep ? pose : anglesFor(stands(next))['Turned left'], fold: undefined })
  }
  return (
    <>
      <b>{name}</b>
      {layer.type === 'text' && (
        <button type="button" className="btn" onClick={onWrite}>
          Edit words
        </button>
      )}
      {words?.canShare && (
        <button
          type="button"
          className="btn"
          title="Puts these words on their screenshot, so every kit without words of its own shows them."
          onClick={onShare}
        >
          Use in every kit
        </button>
      )}
      {words?.canGoBack && (
        <button type="button" className="btn" title="Back to the words on the screenshot" onClick={onGoBack}>
          Automatic
        </button>
      )}
      {ownColour && (
        <label className="flex items-center gap-1.5">
          <input
            type="color"
            className="h-5 w-6 border-0 bg-transparent p-0"
            value={hex(ownColour)}
            onChange={(e) => onColour(e.target.value)}
          />
          {layer.type === 'logo' ? 'Plate' : 'Colour'}
        </label>
      )}
      {layer.type === 'screen' && (
        <>
          <span className="max-w-28 min-w-16 truncate text-dim">{asset?.name ?? 'Empty'}</span>
          <button type="button" className="btn" onClick={onPick}>
            Change…
          </button>
          <button type="button" className="btn" onClick={() => onAssign(null)}>
            Leave empty
          </button>
          <button type="button" className="btn" onClick={() => onAssign(undefined)}>
            Automatic
          </button>
        </>
      )}
      {canPose && !(layer.type === 'screen' && (bare || !devices)) && (
        <DeviceSelect
          label="Device"
          className="w-40"
          ids={layer.type === 'logo' ? [] : (devices ?? [])}
          value={device ?? (pose ? 'tile' : 'flat')}
          onChange={choose}
        >
          <option value="flat">Flat</option>
          {layer.type === 'logo' && <option value="tile">3D tile</option>}
        </DeviceSelect>
      )}
      {canPose && pose && device && !bare && (
        <Folding
          inline
          hinge={hinge}
          of="this phone"
          device={device}
          fold={layer.type === 'screen' ? layer.fold : undefined}
          onFold={onFold}
        />
      )}
      {canPose && (pose || (layer.type === 'screen' && !devices)) && (
        <select
          aria-label="Angle"
          className="field w-28 py-0.5 text-xs"
          value={pose ? (angle ?? 'own') : 'flat'}
          onChange={(e) => onPose({ pose: angles[e.target.value] ?? null })}
        >
          {layer.type === 'screen' && !devices && <option value="flat">Flat</option>}
          {Object.keys(angles).map((k) => (
            <option key={k}>{k}</option>
          ))}
          {pose && !angle && <option value="own">Own angle</option>}
        </select>
      )}
      <button type="button" className="btn sticky right-0 ml-auto" disabled={!edited} onClick={onReset}>
        Reset layer
      </button>
    </>
  )
}
