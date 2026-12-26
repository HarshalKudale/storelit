import { zipSync } from 'fflate'

/** One file with all of these in it, by their paths. They only go in, as pictures are compressed already. */
export const writeZip = (files: Record<string, Uint8Array>) => zipSync(files, { level: 0 })
