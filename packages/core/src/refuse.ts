/** How a change is read: whatever is wrong in it is refused with a sentence that says what is right. */
import { z } from 'zod'

/** An object with only these keys. A wrong one is answered with the right ones. */
export const only = <T extends z.ZodRawShape>(shape: T) =>
  z.strictObject(shape, {
    error: (e) =>
      e.code === 'unrecognized_keys'
        ? `There is no ${e.keys.map((k) => `"${k}"`).join(' or ')} here. There are: ${Object.keys(shape).join(', ')}.`
        : undefined,
  })
/** What went wrong in reading data, a line for each. */
export const problemsOf = (e: z.ZodError, at: string[] = []) =>
  e.issues
    .map(({ path, message }) => (at.length + path.length ? `${[...at, ...path].join('.')}: ${message}` : message))
    .join('\n')

export const stop = (message: string): never => {
  throw new Error(message)
}
/** The thing called `id`, or an error that says what there is. */
export function known<T>(what: string, id: string, all: readonly T[], idOf: (t: T) => string): T {
  return (
    all.find((t) => idOf(t) === id) ??
    stop(`There is no ${what} "${id}". There are: ${all.map(idOf).join(', ') || 'none'}.`)
  )
}
