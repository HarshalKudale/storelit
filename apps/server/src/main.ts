import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { openApp } from './app'
import { run } from './cli'

const home = resolve(process.env.ASSETKIT_HOME || join(homedir(), 'Assetkit'))
const args = process.argv.slice(2)
// Without a command it is the editor.
if (args.length) process.exitCode = await run(args, home)
else await openApp(home)
