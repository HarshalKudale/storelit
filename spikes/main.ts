const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const results: Record<string, unknown> = {}
w.onmessage = (e) => {
  results[e.data.name] = e.data.data
  document.querySelector('#log')!.textContent = JSON.stringify(results, null, 2)
  fetch('/result', { method: 'POST', body: JSON.stringify(results) })
}
