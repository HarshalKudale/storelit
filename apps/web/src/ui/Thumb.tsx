import type { Asset } from '@storelit/schema'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useStore } from '../store'

interface Kept {
  /** Empty until it is read. */
  url: string
  read: Promise<string>
}
/** Outlives the page, so that going from one place to the next does not empty every picture. Of one product only. */
const kept = { product: '', files: new Map<string, Kept>() }

/** A file never changes under its name, which is made from what is in it. */
function keep(product: string, asset: Asset): Kept {
  if (kept.product !== product) {
    for (const { read } of kept.files.values()) read.then(URL.revokeObjectURL, () => {})
    kept.files = new Map()
    kept.product = product
  }
  const { files } = kept
  const known = files.get(asset.file)
  if (known) return known
  const one: Kept = {
    url: '',
    read: api.asset(product, asset).then((blob) => {
      one.url = URL.createObjectURL(blob)
      return one.url
    }),
  }
  files.set(asset.file, one)
  // What failed is tried again on each visit.
  one.read.catch(() => files.delete(asset.file))
  return one
}

export function Thumb({ asset, className }: { asset: Asset; className: string }) {
  const projectId = useStore((s) => s.product!.id)
  const [url, setUrl] = useState(() => (kept.product === projectId && kept.files.get(asset.file)?.url) || '')
  // biome-ignore lint/correctness/useExhaustiveDependencies: the file says it all, other words on it change nothing
  useEffect(() => {
    let gone = false
    keep(projectId, asset).read.then(
      (now) => !gone && setUrl(now),
      (e) => !gone && useStore.getState().fail(e),
    )
    return () => {
      gone = true
    }
  }, [projectId, asset.file])
  if (!url) return <div className={className} />
  return asset.mime.startsWith('video/') ? (
    <video className={`${className} object-contain`} src={url} muted />
  ) : (
    // Dragged by itself, a picture would count as a file from outside.
    <img className={`${className} object-contain`} src={url} alt={asset.name} draggable={false} />
  )
}
