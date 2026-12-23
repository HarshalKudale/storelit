import { byName, withAsset, withFile, withLogo } from '@storelit/core'
import type { Asset, AssetPlatform } from '@storelit/schema'
import { useState } from 'react'
import { api } from '../api'
import { dropped } from '../files'
import { brandColours, importFile } from '../ingest'
import { useStore } from '../store'

export async function setLogo(assetId: string) {
  const { product, update } = useStore.getState()
  const asset = product?.assets.find((a) => a.id === assetId)
  if (!product || !asset) return
  const colours = await brandColours(await api.asset(product.id, asset))
  update((p) => {
    const next = withLogo(p, assetId)
    return { ...next, brand: { ...next.brand, ...colours } }
  })
}

export function useImport() {
  const [busy, setBusy] = useState(false)
  async function add(from: File[] | DataTransfer, platform?: AssetPlatform) {
    const { product, update, fail } = useStore.getState()
    if (!product) return
    const reading = Array.isArray(from) ? { files: from, others: 0 } : dropped(from)
    setBusy(true)
    const { files, others } = await Promise.resolve(reading).catch((e) => {
      fail(e)
      return { files: [], others: 0 }
    })
    const problems: string[] = []
    const remarks: string[] = []
    let replaced = 0
    for (const file of [...files].sort((a, b) => byName(a.name, b.name))) {
      try {
        const { asset, remark } = await importFile(file, product.id, platform)
        if (remark) remarks.push(`${file.name}: ${remark}`)
        const now = useStore.getState().product
        if (now?.id === product.id && withAsset(now, asset, product.assets).replaced) replaced++
        update((p) => (p.id === product.id ? withAsset(p, asset, product.assets).product : p), 'import')
        if (asset.kind === 'logo' && !useStore.getState().product?.brand.logoAssetId) await setLogo(asset.id)
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : e}`)
      }
    }
    const said = [
      replaced &&
        `${replaced === 1 ? 'One file was' : `${replaced} files were`} replaced by the new version with the same name. Undo brings the old back.`,
      others && `${others === 1 ? 'One file' : `${others} files`} in the folder left out: no picture or recording.`,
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
