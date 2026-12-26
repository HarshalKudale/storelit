import { unzipSync } from 'fflate'
import { expect, it } from 'vitest'
import { writeZip } from './zip'

it('holds every file byte for byte, also in folders', () => {
  const files = {
    'play-store/phone-01.png': new Uint8Array([137, 80, 78, 71, 0, 255]),
    'play-store/notes.txt': new TextEncoder().encode('Größe'),
    'app-store/phone-01.png': new Uint8Array(100_000).fill(7),
  }
  expect(unzipSync(writeZip(files))).toEqual(files)
})
