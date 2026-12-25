import type { Plan } from '@storelit/core'
import { type Issue, MOCKUPS } from '@storelit/kits'
import type { Product } from '@storelit/schema'
import { api } from '../api'
import { renderer, supply } from '../worker/client'

export interface Exported {
  folder: string
  files: string[]
  issues: (Issue & { where: string })[]
}

/**
 * Renders and checks everything first, then writes it, and only then takes away what an earlier export left. Mockups
 * join the ones exported before.
 */
export async function exportKit(product: Product, kitId: string, plan: Plan, projectFolder: string): Promise<Exported> {
  const issues: Exported['issues'] = plan.issues.map((i) => ({
    ...i,
    where: plan.artifacts.find((a) => a.artifact.id === i.artifactId)!.artifact.label,
  }))
  const output: { name: string; data: Blob }[] = []
  for (const { artifact, scenes } of plan.artifacts) {
    for (const { job, frames } of scenes) {
      // No store count notices a mockup that is left out.
      if (artifact.role === 'mockup')
        for (const { enabled, missing } of frames)
          if (enabled && missing)
            issues.push({
              level: 'warning',
              rule: 'missing',
              message: `Not exported: ${missing}.`,
              where: artifact.label,
            })
      if (!frames.some((f) => f.file)) continue
      await supply(product, [job])
      const results = await renderer.exportScene(job, artifact)
      const broken = results.some((r) => r.issues.some((i) => i.level === 'error'))
      results.forEach((r, i) => {
        const file = frames[i]!.file!
        issues.push(...r.issues.map((issue) => ({ ...issue, where: file })))
        const { unfinished } = frames[i]!
        if (unfinished)
          issues.push({
            level: 'warning',
            rule: 'empty-text',
            message: `There is ${unfinished}, so that space is empty. Add words or hide the layer.`,
            where: file,
          })
        // A spread with one bad half is left out whole.
        if (!broken) output.push({ name: file, data: new Blob([r.png], { type: 'image/png' }) })
      })
    }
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
