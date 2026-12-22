import { withAsset } from '@assetkit/core'
import type { AssetPlatform } from '@assetkit/schema'
import { useState } from 'react'
import { api } from '../api'
import { brandColours, importFile } from '../ingest'
import { useStore } from '../store'

export async function setLogo(assetId: string) {
  const { product, update } = useStore.getState()
  const asset = product?.assets.find((a) => a.id === assetId)
  if (!product || !asset) return
  const colours = await brandColours(await api.asset(product.id, asset))
  update((p) => ({
    ...p,
    brand: { ...p.brand, ...colours, logoAssetId: assetId },
    assets: p.assets.map((a) => (a.id === assetId ? { ...a, kind: 'logo' as const, platform: undefined } : a)),
  }))
}

export function useImport() {
  const [busy, setBusy] = useState(false)
  async function add(files: File[], platform?: AssetPlatform) {
    const { product, update, fail } = useStore.getState()
    if (!product) return
    setBusy(true)
    const problems: string[] = []
    let replaced = 0
    for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))) {
      try {
        const asset = await importFile(file, product.id, platform)
        const now = useStore.getState().product
        if (now?.id === product.id && withAsset(now, asset, product.assets).replaced) replaced++
        update((p) => (p.id === product.id ? withAsset(p, asset, product.assets).product : p), 'import')
        if (asset.kind === 'logo' && !useStore.getState().product?.brand.logoAssetId) await setLogo(asset.id)
      } catch (e) {
        problems.push(`${file.name}: ${e instanceof Error ? e.message : e}`)
      }
    }
    if (replaced)
      useStore.setState({
        notice: `${replaced === 1 ? 'One file was' : `${replaced} files were`} replaced by the new version with the same name. Undo brings the old back.`,
      })
    if (problems.length) fail(problems.join(' '))
    setBusy(false)
  }
  return { busy, add }
}
