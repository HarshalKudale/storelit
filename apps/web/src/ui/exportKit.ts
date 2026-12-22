import type { Plan } from '@assetkit/core'
import { type Issue, MOCKUPS } from '@assetkit/kits'
import type { Product } from '@assetkit/schema'
import { api } from '../api'
import { useStore } from '../store'
import { renderer, supply } from '../worker/client'

export interface Exported {
  folder: string
  files: string[]
  issues: (Issue & { where: string })[]
}

/** Renders and checks everything first, then replaces the kit's export folder. Mockups join the ones exported before. */
export async function exportKit(product: Product, kitId: string, plan: Plan): Promise<Exported> {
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
  for (const note of plan.notes) output.push({ name: note.file, data: new Blob([note.text]) })
  const folder =
    kitId === MOCKUPS.id
      ? `${useStore.getState().folder}/exports/${kitId}`
      : (await api.clearExports(product.id, kitId)).folder
  for (const f of output) await api.writeExport(product.id, kitId, f.name, f.data)
  return { folder, files: output.map((f) => f.name), issues }
}
