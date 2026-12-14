#!/usr/bin/env node
// Fails when .nvmrc is behind the latest Node LTS release, or @types/node is
// on another major than .nvmrc. The Audit workflow runs it daily.
// Usage: node scripts/check-node-lts.mjs
import { readFileSync } from 'node:fs'

import { repoRoot } from './lib/machine.mjs'
import { checkNodeLts } from './lib/node-lts.mjs'

const read = (path) =>
  readFileSync(new URL(path, `file://${repoRoot}/`), 'utf8')
const response = await fetch('https://nodejs.org/dist/index.json')
if (!response.ok) throw new Error(`nodejs.org answered ${response.status}`)

const { ok, message } = checkNodeLts({
  pinned: read('.nvmrc'),
  typesMajor: Number(
    JSON.parse(read('package.json')).devDependencies['@types/node'].split(
      '.'
    )[0]
  ),
  releases: await response.json(),
  now: Date.now()
})

if (ok) {
  console.log(message)
} else {
  console.error(message)
  process.exitCode = 1
}
