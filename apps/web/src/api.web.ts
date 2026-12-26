/** The web version's own: everything stays in this browser. Nothing is sent anywhere, as there is nobody to send it to. */
import type { Film } from '@storelit/films/schema'
import type { Asset } from '@storelit/schema'
import { ApiError } from './contract'
import { openDisk } from './storage/disk'
import { createProjects } from './storage/projects'
import { drawable } from './svg'

export * from './contract'

/** The storage belongs to the whole address, which the website shares, so the name says whose it is. */
const projects = createProjects(openDisk('storelit-projects'))
const elsewhere = async (_: Film): Promise<never> => {
  throw new ApiError(400, 'Mockups and films are made in the desktop app.')
}

export const api = {
  ...projects,
  /** As something every worker can read: an SVG comes as the picture drawn from it. */
  asset: async (_id: string, asset: Pick<Asset, 'file' | 'mime'>) =>
    drawable(new Blob([await projects.asset(asset.file)], { type: asset.mime })),
  saveFilm: elsewhere,
  deleteFilm: elsewhere,
}
