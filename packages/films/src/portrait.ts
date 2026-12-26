import { type DeviceId, familyOf, isFolding, isWindow, shapeOf, stands } from '@storelit/schema'
import { type Film, FilmSchema } from './schema'

/**
 * One device by itself, for the page on which people choose one. It is on no list and nobody exports it. The ground is
 * that of the page around it.
 */
export const portraitOf = (device: DeviceId, ground: string): Film => {
  const shape = shapeOf(device)
  return FilmSchema.parse({
    id: 'portrait',
    name: 'Portrait',
    order: 0,
    theme: { ground, ink: ground, accent: ground, alt: ground },
    stage: { look: 'soft', sky: 'ground', floor: 'ground', light: [-3, 7, 4] },
    devices: [
      {
        id: 'it',
        device,
        slot: `${shape}.1`,
        // Half open, as a flat one looks like a tablet.
        ...(shape === 'inner' ? { fold: 130 } : {}),
        place: {
          yaw: isFolding(shape) ? -10 : -18,
          pitch: familyOf(device) === 'laptop' ? 20 : 0,
          y: isWindow(device) ? 0.3 : 0,
        },
      },
    ],
    shots: [{ id: 'still', seconds: 1, from: { pitch: stands(device) ? 9 : 5, fill: 0.76, lens: 18 } }],
  })
}
