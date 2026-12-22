// Puts the built app into one installable npm file. Run through: pnpm pack:app
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'

const VERSION = '0.1.0'
const dir = 'out/package'
rmSync(dir, { recursive: true, force: true })
mkdirSync(`${dir}/bin`, { recursive: true })
// The server finds the interface at ../../web/dist, as it does in this repository.
cpSync('apps/server/dist', `${dir}/server/dist`, { recursive: true })
cpSync('apps/web/dist', `${dir}/web/dist`, { recursive: true })
writeFileSync(
  `${dir}/bin/assetkit.js`,
  `#!/usr/bin/env node
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error('assetkit needs Node 22 or newer. This is Node ' + process.versions.node + '.')
  process.exit(1)
}
await import('../server/dist/main.js')
`,
  { mode: 0o755 },
)
writeFileSync(
  `${dir}/README.md`,
  `# assetkit

Makes store images from your screenshots and logo. Run \`assetkit\` and it opens in your browser. It runs only on your
computer and sends nothing anywhere. Projects are folders in \`~/Assetkit\`. Press Ctrl+C to stop it.

Licences of the bundled fonts and libraries: \`web/dist/licences.txt\`.
`,
)
writeFileSync(
  `${dir}/package.json`,
  JSON.stringify(
    {
      name: 'assetkit',
      version: VERSION,
      description: 'Makes store images from your screenshots and logo, on your own computer.',
      // Until the name and licence are decided. Stops an accidental publish; installing the file still works.
      private: true,
      license: 'UNLICENSED',
      type: 'module',
      bin: { assetkit: 'bin/assetkit.js' },
      engines: { node: '>=22' },
      files: ['bin', 'server', 'web'],
    },
    null,
    2,
  ),
)
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const file = execFileSync(npm, ['pack', '--silent', '--pack-destination', '..'], {
  cwd: dir,
  shell: process.platform === 'win32',
})
console.log(`out/${file.toString().trim()}`)
rmSync(dir, { recursive: true, force: true })
