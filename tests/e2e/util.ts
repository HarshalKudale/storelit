import { createHash } from 'node:crypto'

export const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
