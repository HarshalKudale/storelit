import type { Asset } from '@assetkit/schema'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useStore } from '../store'

export function Thumb({ asset, className }: { asset: Asset; className: string }) {
  const projectId = useStore((s) => s.product!.id)
  const [url, setUrl] = useState('')
  useEffect(() => {
    let made = ''
    let gone = false
    api
      .asset(projectId, asset)
      .then((blob) => {
        if (gone) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      })
      .catch(useStore.getState().fail)
    return () => {
      gone = true
      URL.revokeObjectURL(made)
    }
  }, [projectId, asset])
  if (!url) return <div className={className} />
  return asset.mime.startsWith('video/') ? (
    <video className={`${className} object-contain`} src={url} muted />
  ) : (
    <img className={`${className} object-contain`} src={url} alt={asset.name} />
  )
}
