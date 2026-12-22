import type { Asset, Platform, ProjectData, Shot } from '@assetkit/schema'
import { SCHEMA_VERSION, Surface } from '@assetkit/schema'
import { platforms } from '@assetkit/store-specs'
import { useEffect, useState } from 'react'
import { opfs } from '../storage/blobs'
import { ACCEPT, brandColours, describe, importFile } from '../storage/import'
import { PlatformPicker } from './platforms'
import { useStore } from './state'

export function Thumb({ asset }: { asset: Asset }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let made = ''
    let gone = false
    void opfs.get(asset.fileHash).then((blob) => {
      if (gone) return
      made = URL.createObjectURL(new Blob([blob], { type: asset.mime }))
      setUrl(made)
    })
    return () => {
      gone = true
      URL.revokeObjectURL(made)
    }
  }, [asset.fileHash, asset.mime])
  const cls =
    'h-24 w-full rounded bg-[repeating-conic-gradient(#e8e6e0_0_25%,#fff_0_50%)] bg-size-[16px_16px] object-contain'
  if (!url) return <div className={cls} />
  return asset.mime.startsWith('video/') ? (
    <video className={cls} src={url} muted />
  ) : (
    <img className={cls} src={url} alt={asset.name} />
  )
}

/** Every new screenshot becomes a shot, so the list is filled in already. */
function withShot(data: ProjectData, asset: Asset): ProjectData {
  if (asset.kind !== 'screenshot' || !asset.surface) return data
  if (data.shots.some((s) => s.assets.some((a) => a.assetId === asset.id))) return data
  const shot: Shot = {
    id: crypto.randomUUID(),
    schemaVersion: SCHEMA_VERSION,
    projectId: data.project.id,
    surface: asset.surface,
    order: Math.max(-1, ...data.shots.map((s) => s.order)) + 1,
    headline: { en: '' },
    assets: [{ ...(asset.platform ? { platform: asset.platform } : {}), assetId: asset.id, focus: { x: 0.5, y: 0.5 } }],
  }
  return { ...data, shots: [...data.shots, shot] }
}

const withoutAsset = (data: ProjectData, id: string): ProjectData => ({
  ...data,
  shots: data.shots.map((s) => ({ ...s, assets: s.assets.filter((a) => a.assetId !== id) })),
})

export function usage(data: ProjectData, id: string) {
  const uses = data.shots.flatMap((s, i) => (s.assets.some((a) => a.assetId === id) ? [`shot ${i + 1}`] : []))
  if (data.project.brand.logoAssetId === id) uses.unshift('the logo')
  return uses
}

export function Assets() {
  const data = useStore((s) => s.data)!
  const { update, fail } = useStore.getState()
  const { project, assets } = data
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState('')

  async function makeLogo(asset: Asset) {
    const colours = await brandColours(await opfs.get(asset.fileHash))
    update((d) => ({
      ...d,
      project: { ...d.project, brand: { ...d.project.brand, ...colours, logoAssetId: asset.id } },
    }))
  }

  async function add(files: File[]) {
    setBusy(true)
    const problems: string[] = []
    for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
      try {
        const asset = await importFile(file, project.id, project.platforms)
        update((d) => withShot({ ...d, assets: [...d.assets, asset] }, asset))
        if (asset.kind === 'logo' && !useStore.getState().data?.project.brand.logoAssetId) await makeLogo(asset)
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : e}`)
      }
    }
    await navigator.storage.persist()
    if (problems.length) fail(problems.join(' '))
    setBusy(false)
  }

  function correct(asset: Asset, patch: Partial<Asset>) {
    const next: Asset = { ...asset, ...patch }
    if (next.kind !== 'screenshot') delete next.surface
    else
      next.surface ??=
        project.platforms.includes('android') || project.platforms.includes('iphone') ? 'phone' : 'desktop'
    if (!next.platform) delete next.platform
    update((d) => {
      // Only shots that no longer fit are touched; an unused, empty shot goes away.
      const moved = next.kind !== asset.kind || next.surface !== asset.surface || next.platform !== asset.platform
      let out = { ...d, assets: d.assets.map((a) => (a.id === asset.id ? next : a)) }
      if (moved) {
        out = withoutAsset(out, asset.id)
        out = { ...out, shots: out.shots.filter((s) => s.assets.length || s.headline.en) }
        out = withShot(out, next)
      }
      if (next.kind !== 'logo' && out.project.brand.logoAssetId === asset.id) {
        const { logoAssetId: _, ...brand } = out.project.brand
        out = { ...out, project: { ...out.project, brand } }
      }
      return out
    })
  }

  async function replace(asset: Asset, file: File) {
    try {
      const info = await describe(file)
      const fileHash = await opfs.put(file)
      update((d) => ({
        ...d,
        assets: d.assets.map((a) =>
          a.id === asset.id
            ? { ...a, fileHash, name: file.name, mime: file.type, width: info.width, height: info.height }
            : a,
        ),
      }))
    } catch (e) {
      fail(e)
    }
  }

  const remove = (id: string) =>
    update((d) => {
      const out = withoutAsset(d, id)
      const brand = { ...out.project.brand }
      if (brand.logoAssetId === id) delete brand.logoAssetId
      return {
        ...out,
        project: { ...out.project, brand },
        assets: out.assets.filter((a) => a.id !== id),
        shots: out.shots.filter((s) => s.assets.length || s.headline.en),
      }
    })

  const project_ = (patch: Partial<typeof project>) => update((d) => ({ ...d, project: { ...d.project, ...patch } }))

  return (
    <div className="space-y-6">
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          void add([...e.dataTransfer.files])
        }}
        className={`block cursor-pointer rounded-lg border-2 border-dashed p-8 text-center focus-within:border-go ${over ? 'border-go bg-go/10' : 'border-line'}`}
      >
        <span className="font-semibold">{busy ? 'Adding…' : 'Drop your logo, screenshots and recordings here'}</span>
        <span className="mt-1 block text-sm text-soft">or click to choose files</span>
        <input
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          onChange={(e) => {
            void add([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
      </label>

      <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {assets.map((asset) => (
          <li key={asset.id} className="card space-y-2 p-3" data-testid="asset">
            <Thumb asset={asset} />
            <p className="truncate text-sm" title={asset.name}>
              {asset.name}
            </p>
            <p className="text-xs text-soft">
              {asset.width}×{asset.height}
              {project.brand.logoAssetId === asset.id && ' · used as logo'}
            </p>
            <select
              aria-label={`Type of ${asset.name}`}
              className="field"
              value={asset.kind}
              onChange={(e) => correct(asset, { kind: e.target.value as Asset['kind'] })}
            >
              <option value="logo">Logo</option>
              <option value="screenshot">Screenshot</option>
              <option value="recording">Recording</option>
            </select>
            {asset.kind === 'screenshot' && (
              <>
                <select
                  aria-label={`Screen type of ${asset.name}`}
                  className="field"
                  value={asset.surface}
                  onChange={(e) => correct(asset, { surface: Surface.parse(e.target.value) })}
                >
                  {Surface.options.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Platform of ${asset.name}`}
                  className="field"
                  value={asset.platform ?? ''}
                  onChange={(e) => correct(asset, { platform: (e.target.value || undefined) as Platform | undefined })}
                >
                  <option value="">Any browser</option>
                  {platforms.map((p) => (
                    <option key={p.id} value={p.id}>
                      Only {p.label}
                    </option>
                  ))}
                </select>
              </>
            )}
            <div className="flex flex-wrap gap-1">
              {asset.kind === 'logo' && project.brand.logoAssetId !== asset.id && (
                <button type="button" className="btn" onClick={() => makeLogo(asset).catch(fail)}>
                  Use as logo
                </button>
              )}
              <label className="btn">
                Replace
                <input
                  type="file"
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={(e) => e.target.files?.[0] && replace(asset, e.target.files[0])}
                />
              </label>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  usage(data, asset.id).length && removing !== asset.id ? setRemoving(asset.id) : remove(asset.id)
                }
              >
                Delete
              </button>
            </div>
            {removing === asset.id && (
              <p className="text-xs text-bad">
                Used by {usage(data, asset.id).join(', ')}. Press Delete again to remove it.
              </p>
            )}
          </li>
        ))}
      </ul>

      <section className="card space-y-3">
        <h2 className="font-semibold">Project</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Name
            <input className="field mt-1" value={project.name} onChange={(e) => project_({ name: e.target.value })} />
          </label>
          <label className="text-sm font-medium">
            Tagline
            <input
              className="field mt-1"
              value={project.tagline.en ?? ''}
              onChange={(e) => project_({ tagline: { ...project.tagline, en: e.target.value } })}
            />
          </label>
        </div>
        <div className="flex gap-4 text-sm font-medium">
          {(['primary', 'accent'] as const).map((key) => (
            <label key={key} className="flex items-center gap-2">
              {key === 'primary' ? 'Main colour' : 'Accent colour'}
              <input
                type="color"
                value={project.brand[key]}
                onChange={(e) => project_({ brand: { ...project.brand, [key]: e.target.value } })}
              />
            </label>
          ))}
        </div>
        <PlatformPicker value={project.platforms} onChange={(next) => project_({ platforms: next })} />
      </section>
      <a className="btn btn-go inline-block" href={`#/${project.id}/shots`}>
        Next: order the shots
      </a>
    </div>
  )
}
