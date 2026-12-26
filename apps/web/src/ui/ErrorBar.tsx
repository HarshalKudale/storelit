import { isWeb } from '../edition'
import { useStore } from '../store'

export function ErrorBar() {
  const { error, notice, unsaved, retry } = useStore()
  const name = useStore((s) => s.product?.name)
  return (
    <>
      {unsaved && (
        <p role="alert" className="flex gap-3 border-b border-bad bg-panel px-4 py-2 text-sm text-bad">
          <span className="grow">
            The last changes to “{name}” are not {isWeb ? 'saved' : 'on disk'} yet. {unsaved} They are kept here and
            tried again every few seconds.
          </span>
          <button type="button" className="btn" onClick={retry}>
            Try now
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="flex gap-3 border-b border-bad bg-panel px-4 py-2 text-sm text-bad">
          <span className="grow">{error}</span>
          <button type="button" className="btn" onClick={() => useStore.setState({ error: '' })}>
            Dismiss
          </button>
        </p>
      )}
      {notice && (
        <p className="flex gap-3 border-b border-warn bg-panel px-4 py-2 text-sm text-warn">
          <span className="grow">{notice}</span>
          <button type="button" className="btn" onClick={() => useStore.setState({ notice: '' })}>
            Dismiss
          </button>
        </p>
      )}
    </>
  )
}
