import type { Artifact, Kit } from './schema'

const size = (id: string, label: string, width: number, height: number): Artifact => ({
  id,
  label,
  role: 'mockup',
  size: { width, height },
  count: { min: 0, max: null },
  required: false,
  alpha: false,
  textPolicy: 'allowed',
  forbid: [],
  // Named after the preset, so that one mockup never replaces another.
  file: `{template}-${id}.png`,
  advice: [],
  reminders: [],
})

/**
 * Pictures of the product on devices, for anywhere but a store. It works like a kit, so mockups are planned, edited and
 * drawn by the same code, but no store asks for these: the sizes are ours and there is no source to check.
 */
export const MOCKUPS: Kit = {
  id: 'mockups',
  name: 'Mockups',
  productTypes: ['any'],
  artifacts: [
    size('wide', 'Wide', 2400, 1350),
    size('square', 'Square', 2000, 2000),
    size('tall', 'Portrait', 1600, 2000),
  ],
}
