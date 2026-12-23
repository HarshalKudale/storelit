// Puts the built app into one installable npm file. Run through: pnpm pack:app
// Built somewhere else: node scripts/pack.ts --server=<folder> --web=<folder>
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const VERSION = JSON.parse(readFileSync('package.json', 'utf8')).version
const from = (name: string, usual: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? usual
const dir = 'out/package'
rmSync(dir, { recursive: true, force: true })
mkdirSync(`${dir}/bin`, { recursive: true })
// The server finds the interface at ../../web/dist, as it does in this repository.
cpSync(from('server', 'apps/server/dist'), `${dir}/server/dist`, { recursive: true })
cpSync(from('web', 'apps/web/dist'), `${dir}/web/dist`, { recursive: true })
writeFileSync(
  `${dir}/bin/storelit.js`,
  `#!/usr/bin/env node
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error('Storelit needs Node 22 or newer. This is Node ' + process.versions.node + '.')
  process.exit(1)
}
await import('../server/dist/main.js')
`,
  { mode: 0o755 },
)
writeFileSync(
  `${dir}/README.md`,
  `# Storelit

Makes store images from your screenshots and logo. Run \`storelit\` and it opens in your browser. It runs only on your
computer and sends nothing anywhere. Projects are folders in \`~/Storelit\`. Press Ctrl+C to stop it.

\`storelit help\` lists the commands, which do the same without opening anything. They draw with an installed Chrome,
Chromium, Brave or Edge. For an agent: \`storelit skill --to <its skills folder>\`, or \`storelit mcp\`
as an MCP server.

MIT licence. Those of the bundled fonts, libraries and 3D models: \`web/dist/licences.txt\`.
`,
)
cpSync('LICENSE', `${dir}/LICENSE`)
writeFileSync(
  `${dir}/package.json`,
  JSON.stringify(
    {
      name: 'storelit',
      version: VERSION,
      description: 'Makes store images from your screenshots and logo, on your own computer.',
      // Until it goes to npm on purpose. Stops an accidental publish; installing the file still works.
      private: true,
      license: 'MIT',
      type: 'module',
      bin: { storelit: 'bin/storelit.js' },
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
