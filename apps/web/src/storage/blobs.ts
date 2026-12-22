/** All file access goes through this, so another backend can replace OPFS. */
export interface BlobStore {
  put(data: Blob): Promise<string>
  get(hash: string): Promise<Blob>
  delete(hash: string): Promise<void>
  list(): Promise<string[]>
  usage(): Promise<number>
}

export async function sha256(data: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await data.arrayBuffer())
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const dir = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('files', { create: true })

async function names(handle: FileSystemDirectoryHandle) {
  const out: string[] = []
  for await (const name of (handle as unknown as { keys(): AsyncIterable<string> }).keys()) out.push(name)
  return out
}

export const opfs: BlobStore = {
  async put(data) {
    const hash = await sha256(data)
    const handle = await (await dir()).getFileHandle(hash, { create: true })
    // Same hash means same bytes, so a complete file is left alone.
    if ((await handle.getFile()).size !== data.size) {
      const writer = await handle.createWritable()
      await writer.write(data)
      await writer.close()
    }
    return hash
  },
  async get(hash) {
    return (await (await dir()).getFileHandle(hash)).getFile()
  },
  async delete(hash) {
    await (await dir()).removeEntry(hash)
  },
  async list() {
    return names(await dir())
  },
  async usage() {
    const d = await dir()
    let total = 0
    for (const name of await names(d)) total += (await (await d.getFileHandle(name)).getFile()).size
    return total
  },
}
