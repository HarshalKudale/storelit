/** Where the web version keeps things: IndexedDB. What is done in one go happens as a whole or not at all, in any tab. */
import { ApiError } from '../contract'

const SHELVES = ['projects', 'files', 'exports', 'templates'] as const
export type Shelf = (typeof SHELVES)[number]
/** From the general to the particular, as folders are. */
export type Key = readonly string[]

export interface Records {
  get<T>(shelf: Shelf, key: Key): Promise<T | undefined>
  /** Everything whose key begins like this. */
  all<T>(shelf: Shelf, within?: Key): Promise<T[]>
  put(shelf: Shelf, key: Key, value: unknown): Promise<void>
  /** Takes away everything whose key begins like this. */
  remove(shelf: Shelf, within: Key): Promise<void>
}
export interface Disk {
  /** In both, `work` waits for nothing but these records. The browser takes it for finished as soon as it waits for something else. */
  read<T>(work: (records: Records) => Promise<T>): Promise<T>
  write<T>(work: (records: Records) => Promise<T>): Promise<T>
}

const noRoom = (e: unknown) => (e instanceof DOMException || e instanceof Error) && e.name === 'QuotaExceededError'
/** What went wrong, for the person who has to do something about it. */
function told(e: unknown) {
  if (noRoom(e))
    return new ApiError(
      507,
      'There is no more room for Storelit in this browser. Delete a project that you no longer need, or free some space on this computer.',
    )
  return e
}
const refused = (e: unknown) =>
  e instanceof DOMException && e.name === 'VersionError'
    ? new ApiError(0, 'Storelit was updated in another tab. Reload this page to go on.')
    : new ApiError(
        0,
        'This browser does not let Storelit keep anything, so there is nowhere to put a project. A private window or a strict privacy setting can be the reason.',
      )

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((done, fail) => {
    request.onsuccess = () => done(request.result)
    request.onerror = () => fail(request.error)
  })
/** A list sorts after every word, so an empty one is past the last. */
const range = (within: Key) => IDBKeyRange.bound([...within], [...within, []])

const recordsOf = (tx: IDBTransaction): Records => ({
  get: (shelf, key) => answer(tx.objectStore(shelf).get([...key])),
  all: (shelf, within = []) => answer(tx.objectStore(shelf).getAll(range(within))),
  put: async (shelf, key, value) => {
    await answer(tx.objectStore(shelf).put(value, [...key]))
  },
  remove: (shelf, within) => answer(tx.objectStore(shelf).delete(range(within))),
})

export function openDisk(name: string): Disk {
  let opened: Promise<IDBDatabase> | undefined
  const forget = () => {
    opened = undefined
  }
  const open = () => {
    opened ??= new Promise<IDBDatabase>((done, fail) => {
      // In some browsers asking for it is what fails, so this is in here.
      const request = indexedDB.open(name, 1)
      request.onupgradeneeded = () => {
        for (const shelf of SHELVES) request.result.createObjectStore(shelf)
      }
      request.onsuccess = () => {
        const db = request.result
        // A newer version in another tab waits until this one lets go.
        db.onversionchange = () => {
          db.close()
          forget()
        }
        // The data of the site was cleared.
        db.onclose = forget
        done(db)
      }
      request.onerror = () => fail(request.error)
    }).catch((e) => {
      forget()
      throw refused(e)
    })
    return opened
  }
  /**
   * Chromium goes on counting what it just had no room for, and so refuses the smallest change too, until something is
   * deleted. It need not exist.
   */
  const letGo = async () => {
    const tx = (await open()).transaction('files', 'readwrite')
    tx.objectStore('files').delete([])
    await new Promise((done) => {
      tx.oncomplete = tx.onabort = done
    })
  }
  async function during<T>(mode: IDBTransactionMode, work: (records: Records) => Promise<T>): Promise<T> {
    const tx = (await open()).transaction(SHELVES, mode)
    // That there is no room may only turn out at the very end, after each single thing went well.
    const over = new Promise<void>((done, fail) => {
      tx.oncomplete = () => done()
      tx.onabort = () => fail(tx.error)
    })
    over.catch(() => {})
    try {
      const result = await work(recordsOf(tx))
      await over
      return result
    } catch (e) {
      try {
        tx.abort()
      } catch {
        // It has ended by itself.
      }
      const why = tx.error ?? e
      if (noRoom(why)) await letGo().catch(() => {})
      throw told(why)
    }
  }
  return { read: (work) => during('readonly', work), write: (work) => during('readwrite', work) }
}
