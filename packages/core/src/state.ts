/** How far a kit is, for the pages that list kits. */
import type { Kit } from '@storelit/kits'
import type { Product } from '@storelit/schema'
import type { Template } from '@storelit/templates'
import { emptyDocument, plan, templateOf } from './index'

export interface KitState {
  /** Pictures an export would write now, of those that are not switched off. */
  ready: number
  total: number
  /** Everything the store insists on is there. */
  complete: boolean
  /** What the other pictures wait for, such as "3 need a screenshot". */
  waiting: string[]
}
export function kitState(product: Product, kit: Kit, mine: readonly Template[] = []): KitState {
  const template = templateOf(product, kit, mine)
  if (!template) return { ready: 0, total: 0, complete: false, waiting: [] }
  const { artifacts, issues } = plan(product, kit, template, product.documents[kit.id] ?? emptyDocument(template.id))
  const frames = artifacts.flatMap((a) => a.scenes.flatMap((s) => s.frames)).filter((f) => f.enabled)
  const why = new Map<string, number>()
  for (const { missing } of frames) if (missing) why.set(missing, (why.get(missing) ?? 0) + 1)
  const ready = frames.filter((f) => f.file).length
  return {
    ready,
    total: frames.length,
    complete: ready > 0 && !issues.some((i) => i.level === 'error'),
    waiting: [...why].map(([reason, n]) => `${n} ${n === 1 ? reason : reason.replace(/^needs/, 'need')}`),
  }
}
