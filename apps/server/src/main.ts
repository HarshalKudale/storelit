import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { openApp } from './app'
import { run } from './cli'
import { serveMcp } from './mcp'

const home = resolve(process.env.STORELIT_HOME || join(homedir(), 'Storelit'))
const args = process.argv.slice(2)
// Without a command it is the editor.
if (args[0] === 'mcp') {
  await serveMcp(home)
  // Whatever was still being done has nobody to go to.
  process.exit()
} else if (args.length) process.exitCode = await run(args, home)
else await openApp(home)
