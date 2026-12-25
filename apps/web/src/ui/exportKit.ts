import { type Plan, type PlannedArtifact, paceOf } from '@storelit/core'
import { type Issue, MOCKUPS } from '@storelit/kits'
import type { Product } from '@storelit/schema'
import { api } from '../api'
import { renderer, supply } from '../worker/client'

export interface Exported {
  folder: string
  files: string[]
  issues: (Issue & { where: string })[]
}
/** How far the pictures of a kit are. */
export interface KitProgress {
  /** Pictures that are done, and how many there will be. */
  done: number
  all: number
  /** 0 to 1. */
  part: number
  gone: number
  left?: number
}

/** Everything of a plan that is drawn, with the pixels of it. */
const drawnIn = (plan: Plan) =>
  plan.artifacts.flatMap(({ artifact, scenes }) =>
    scenes
      .filter((s) => s.frames.some((f) => f.file))
      .map(({ job, frames }) => ({ artifact, job, frames, size: job.frame.width * job.frame.height * job.scene.span })),
  )
export const picturesIn = (plan: Plan) => drawnIn(plan).reduce((n, d) => n + d.frames.length, 0)

/** What is known about a kit before anything of it is drawn, with the kind of picture that it is about. */
export const issuesIn = (plan: Plan): Exported['issues'] => [
  ...plan.issues.map((i) => ({
    ...i,
    where: plan.artifacts.find((a) => a.artifact.id === i.artifactId)!.artifact.label,
  })),
  ...plan.artifacts
    .flatMap((a) => a.scenes.flatMap((s) => s.frames))
    .flatMap(({ file, unfinished }) =>
      file && unfinished
        ? [
            {
              level: 'warning' as const,
              rule: 'empty-text',
              message: `There is ${unfinished}, so that space is empty. Add words or hide the layer.`,
              where: file,
            },
          ]
        : [],
    ),
]

/** Seconds that a million pixels of a kit take here, by drawing one of its pictures. The first time holds the loading. */
export async function timeOfKit(product: Product, plan: Plan): Promise<number | undefined> {
  const [one] = drawnIn(plan)
  if (!one) return undefined
  await supply(product, [one.job])
  await renderer.exportScene(one.job, one.artifact)
  const began = performance.now()
  await renderer.exportScene(one.job, one.artifact)
  return (performance.now() - began) / 1000 / (one.size / 1e6)
}
export const wholeTimeOfKit = (plan: Plan, each: number) => drawnIn(plan).reduce((n, d) => n + (d.size / 1e6) * each, 0)

/**
 * Renders and checks everything first, then writes it, and only then takes away what an earlier export left. Mockups
 * join the ones exported before. Null when it was stopped, which it can be until the first file is written: after that,
 * files of two exports would be left beside each other.
 */
export async function exportKit(
  product: Product,
  kitId: string,
  plan: Plan,
  projectFolder: string,
  { step, signal }: { step?(progress: KitProgress): void; signal?: AbortSignal } = {},
): Promise<Exported | null> {
  const issues = issuesIn(plan)
  const lacking = ({ artifact, scenes }: PlannedArtifact) =>
    // No store count notices a mockup that is left out.
    artifact.role === 'mockup'
      ? scenes.flatMap((s) => s.frames.flatMap(({ enabled, missing }) => (enabled && missing ? [missing] : [])))
      : []
  for (const planned of plan.artifacts)
    for (const missing of lacking(planned))
      issues.push({
        level: 'warning',
        rule: 'missing',
        message: `Not exported: ${missing}.`,
        where: planned.artifact.label,
      })
  const output: { name: string; data: Blob }[] = []
  const drawn = drawnIn(plan)
  const pace = paceOf(drawn.map(({ size }) => ({ size, drawn: true })))
  const all = picturesIn(plan)
  const began = performance.now()
  let done = 0
  const tell = (scenes: number) => {
    const gone = (performance.now() - began) / 1000
    pace.tell(scenes, gone)
    const left = pace.left()
    step?.({ done, all, part: pace.part(), gone, ...(left === undefined ? {} : { left }) })
  }
  tell(0)
  for (const [n, { artifact, job, frames }] of drawn.entries()) {
    await supply(product, [job])
    if (signal?.aborted) return null
    const results = await renderer.exportScene(job, artifact)
    if (signal?.aborted) return null
    const broken = results.some((r) => r.issues.some((i) => i.level === 'error'))
    results.forEach((r, i) => {
      const file = frames[i]!.file!
      issues.push(...r.issues.map((issue) => ({ ...issue, where: file })))
      // A spread with one bad half is left out whole.
      if (!broken) output.push({ name: file, data: new Blob([r.png], { type: 'image/png' }) })
    })
    done += frames.length
    tell(n + 1)
  }
  const folder = `${projectFolder}/exports/${plan.folder}`
  if (!output.length) {
    issues.push({
      level: 'warning',
      rule: 'nothing',
      message: 'There was nothing to write, so files of an earlier export stay as they are.',
      where: 'This kit',
    })
    return { folder, files: [], issues }
  }
  for (const note of plan.notes) output.push({ name: note.file, data: new Blob([note.text]) })
  for (const f of output) await api.writeExport(product.id, plan.folder, f.name, f.data)
  const files = output.map((f) => f.name)
  if (kitId !== MOCKUPS.id) await api.finishExport(product.id, kitId, files)
  return { folder, files, issues }
}
