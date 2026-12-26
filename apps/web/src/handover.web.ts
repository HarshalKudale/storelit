import { download } from './download'
import type { Job } from './exports'
import { folderIn } from './exports'

/** One press of Export gives one ZIP, as browsers may stop a page that downloads several files in a row. */
export const handOver = ([first, ...rest]: Job[]) =>
  download(
    first!.product,
    [first!, ...rest].map((job) => ({ folder: folderIn(job.what), files: job.made!.files })),
  )
