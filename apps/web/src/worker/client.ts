import { wrap } from 'comlink'
import type { RenderApi } from './render.worker'

export const renderer = wrap<RenderApi>(new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' }))
