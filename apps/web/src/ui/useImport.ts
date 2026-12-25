import { byName, type Target, withAsset, withDropped, withFile, withLogo } from '@storelit/core'
import type { Asset, AssetPlatform, DeviceId } from '@storelit/schema'
import { useState } from 'react'
import { api } from '../api'
import { dropped } from '../files'
import { brandColours, importFile } from '../ingest'
import { useStore } from '../store'
import { useHere } from './here'

/** `merge` makes it one step to undo with what came just before. */
export async function setLogo(assetId: string, merge?: string) {
  const { product, update } = useStore.getState()
  const asset = product?.assets.find((a) => a.id === assetId)
  if (!product || !asset) return
  const colours = await brandColours(await api.asset(product.id, asset))
  update((p) => {
    const next = withLogo(p, assetId)
    return { ...next, brand: { ...next.brand, ...colours } }
  }, merge)
}

export function useImport() {
  const here = useHere()
  const [busy, setBusy] = useState(false)
  /**
   * Of files that come with a `target`, the first that can be shown there is. The others are only added. It is one step to
   * undo.
   */
  async function add(
    from: File[] | DataTransfer,
    platform?: AssetPlatform,
    target?: Target | Promise<Target | undefined>,
    device?: DeviceId,
  ) {
    const { product } = here
    const { fail } = useStore.getState()
    const reading = Array.isArray(from) ? { files: from, others: 0 } : dropped(from)
    setBusy(true)
    // Another drop right after is a step of its own.
    const step = `import ${performance.now()}`
    const { files, others } = await Promise.resolve(reading).catch((e) => {
      fail(e)
      return { files: [], others: 0 }
    })
    const problems: string[] = []
    const remarks: string[] = []
    let replaced = 0
    let open = await target
    let why = ''
    for (const file of [...files].sort((a, b) => byName(a.name, b.name))) {
      try {
        const { asset, remark } = await importFile(file, product.id, platform)
        if (remark) remarks.push(`${file.name}: ${remark}`)
        const now = here.now()
        // Another project was opened meanwhile. The file stays in the folder of the one it was meant for.
        if (now?.id !== product.id) break
        const had = now.brand.logoAssetId
        const next: ReturnType<typeof withDropped> = open
          ? withDropped(now, asset, product.assets, open)
          : withAsset(now, asset, product.assets, device)
        if (next.replaced) replaced++
        here.update(() => next.product, step)
        if (next.why) why ||= next.why
        else open = undefined
        const logo = next.product.brand.logoAssetId
        if (logo && logo !== had) await setLogo(logo, step)
        else if (asset.kind === 'logo' && !logo) await setLogo(asset.id, step)
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : e}`)
      }
    }
    const said = [
      replaced &&
        `${replaced === 1 ? 'One file was' : `${replaced} files were`} replaced by the new version with the same name. Undo brings the old back.`,
      others && `${others === 1 ? 'One file' : `${others} files`} in the folder left out: no picture or recording.`,
      // Where one of them found its place, the others need no word.
      open && why,
      ...remarks,
    ].filter(Boolean)
    if (said.length) useStore.setState({ notice: said.join(' ') })
    if (problems.length) fail(problems.join(' '))
    setBusy(false)
  }
  /** Another file in the place of one, wherever it is shown. */
  async function replace(old: Asset, file: File) {
    const { product, update, fail } = useStore.getState()
    if (!product) return
    setBusy(true)
    try {
      const { asset, remark } = await importFile(file, product.id)
      update((p) => (p.id === product.id ? withFile(p, old.id, asset) : p))
      if (remark) useStore.setState({ notice: `${file.name}: ${remark}` })
    } catch (e) {
      fail(e)
    }
    setBusy(false)
  }
  return { busy, add, replace }
}
