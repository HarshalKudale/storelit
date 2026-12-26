/** Mockups and films are not in the web version. An address of one says where they are made. */

import { DESKTOP_APP } from '../edition'
import { useStore } from '../store'
import { AREAS, areaPath, Page, Shell } from './Shell'

export function Stage({ address }: { address: string }) {
  const { id } = useStore((s) => s.product)!
  const area = address.startsWith('cinematics') ? 'cinematics' : 'mockups'
  return (
    <Shell area={area} path={[{ name: AREAS[area] }]}>
      <Page>
        <div className="max-w-xl space-y-3 text-sm">
          <p>{AREAS[area]} are made in the desktop app. This web version makes store kits.</p>
          <p className="flex gap-2">
            <a className="btn btn-go" href={areaPath(id, 'kits')}>
              Open store kits
            </a>
            <a className="btn" href={DESKTOP_APP} target="_blank" rel="noreferrer">
              Get the desktop app
            </a>
          </p>
        </div>
      </Page>
    </Shell>
  )
}
