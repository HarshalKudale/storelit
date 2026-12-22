// Builds the app with one extra kit, template and film added as data files only, then serves it
// with a throwaway project root, so tests never touch ~/Assetkit.
import { execSync, spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const added = [
  'packages/kits/data/zz-dummy.json',
  'packages/templates/data/dummy-board',
  'packages/kits/data/types/zz-dummy.json',
  'packages/films/data/zz-dummy.json',
]
const out = resolve('test-results-app')
rmSync(out, { recursive: true, force: true })
mkdirSync(added[1], { recursive: true })
copyFileSync('tests/e2e/dummy/kit.json', added[0])
copyFileSync('tests/e2e/dummy/type.json', added[2])
copyFileSync('tests/e2e/dummy/film.json', added[3])
copyFileSync('tests/e2e/dummy/template.json', `${added[1]}/dummy.json`)
try {
  execSync(`pnpm --filter @assetkit/web exec vite build --outDir ${out}/web --emptyOutDir`, { stdio: 'inherit' })
  execSync(`pnpm exec vite build apps/server --outDir ${out}/server --emptyOutDir`, { stdio: 'inherit' })
} finally {
  for (const path of added) rmSync(path, { recursive: true, force: true })
}
const env = {
  ...process.env,
  ASSETKIT_HOME: `${out}/home`,
  ASSETKIT_WEB: `${out}/web`,
  ASSETKIT_PORT: '4199',
  ASSETKIT_NO_OPEN: '1',
}
const server = spawn('node', [`${out}/server/main.js`], { env, stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill())
