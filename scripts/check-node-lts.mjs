#!/usr/bin/env node
// Fails when .nvmrc is behind the latest Node LTS release, or @types/node is
// on another major than .nvmrc. The Audit workflow runs it daily.
// Usage: node scripts/check-node-lts.mjs
import { readFileSync } from 'node:fs'

import { checkNodeLts } from './lib/node-lts.mjs'

// Two fixed files beside this folder: no path comes from outside.
const nvmrc = readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8')
const manifest = readFileSync(
  new URL('../package.json', import.meta.url),
  'utf8'
)
const response = await fetch('https://nodejs.org/dist/index.json')
if (!response.ok) throw new Error(`nodejs.org answered ${response.status}`)

const { ok, message } = checkNodeLts({
  pinned: nvmrc,
  typesMajor: Number.parseInt(
    JSON.parse(manifest).devDependencies['@types/node'].replace(/^\D+/, ''),
    10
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
