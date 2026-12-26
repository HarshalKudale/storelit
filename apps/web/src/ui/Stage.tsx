import { type At, readAddress } from '@storelit/core'
import { useMemo } from 'react'
import { useStore } from '../store'
import { DevicePage, DevicesPage } from './Browse'
import { useOwn } from './here'
import { PresetPage } from './Preset'
import { AREAS, areaPath, Page, Shell } from './Shell'

/** What can be made with a device, as far as the address says which one and which preset. */
export function Stage({ address }: { address: string }) {
  const product = useStore((s) => s.product)!
  const own = useOwn()
  const { kit, device, made, wrong } = useMemo((): Partial<At> & { wrong?: string } => {
    try {
      return readAddress(address, own, product)
    } catch (e) {
      return { wrong: e instanceof Error ? e.message : String(e) }
    }
  }, [address, own, product])
  // The same one for as long as it is about the same preset, however much is changed in it.
  const at = useMemo(() => kit && device && made && { kit, device, made }, [kit, device, made])
  if (at) return <PresetPage at={at} />
  if (kit && device) return <DevicePage key={device} kit={kit} device={device} />
  if (kit) return <DevicesPage key={kit} kit={kit} />
  const area = address.startsWith('cinematics') ? 'cinematics' : 'mockups'
  return (
    <Shell area={area} path={[{ name: AREAS[area], href: areaPath(product.id, area) }, { name: 'Not found' }]}>
      <Page>
        <div className="max-w-xl space-y-3 text-sm">
          <p>{wrong}</p>
          <a className="btn" href={areaPath(product.id, area)}>
            Show all devices
          </a>
        </div>
      </Page>
    </Shell>
  )
}
