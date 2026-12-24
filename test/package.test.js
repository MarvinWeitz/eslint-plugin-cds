'use strict'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const lib = fs.readdirSync(path.join(root, 'lib'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name))

describe('built package', () => {
  it('has type declarations that TypeScript can check without skipLibCheck', () => {
    const tsc = path.join(path.dirname(require.resolve('typescript/package.json')), 'bin', 'tsc')
    const declarations = lib.filter((file) => file.endsWith('.d.ts'))
    const options = ['--noEmit', '--strict', '--module', 'node16', '--target', 'es2022', '--types', 'node']
    const { stdout } = spawnSync(process.execPath, [tsc, ...options, ...declarations], { cwd: root, encoding: 'utf8' })
    // Only this package counts, not the declarations of its dependencies
    assert.doesNotMatch(stdout, /^lib/m)
  })

  it('has no source maps, because it does not contain the sources', () => {
    assert.deepEqual(lib.filter((file) => file.endsWith('.map')), [])
  })
})
