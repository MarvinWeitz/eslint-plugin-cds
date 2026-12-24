'use strict'
const { after, describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { loadCompiler } = require('../lib/compiler')
const { parseForESLint } = require('..').parsers.cds

describe('CDS compiler', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eslint-plugin-cds-'))
  after(() => fs.rmSync(root, { recursive: true, force: true }))

  /** Installs a stand-in for @sap/cds and its compiler in a package below the temporary folder. */
  const install = (name, compiler) => {
    const directory = path.join(root, name)
    for (const [module, code] of [['cds', ''], ['cds-compiler', compiler]]) {
      const target = path.join(directory, 'node_modules', '@sap', module)
      fs.mkdirSync(target, { recursive: true })
      fs.writeFileSync(path.join(target, 'package.json'), JSON.stringify({ name: `@sap/${module}`, main: 'index.js' }))
      fs.writeFileSync(path.join(target, 'index.js'), code)
    }
    return directory
  }

  it('comes from the package of the linted file, not from the working directory', () => {
    const standIn = (name) => `exports.parse = { cdl: () => ({ definitions: { '${name}': {} } }) }`
    const definitions = (directory) =>
      Object.keys(parseForESLint('', { filePath: path.join(directory, 'db', 'schema.cds') }).services.csn.definitions)
    assert.deepEqual(definitions(install('one', standIn('one'))), ['one'])
    assert.deepEqual(definitions(install('two', standIn('two'))), ['two'])
  })

  it('falls back to the working directory for a file outside of any package', () => {
    assert.equal(loadCompiler(path.join(root, 'nowhere')), require('@sap/cds-compiler'))
  })

  it('reports its own error when it fails to load', () => {
    const directory = install('broken', "throw new Error('broken compiler')")
    assert.throws(() => loadCompiler(directory), /broken compiler/)
  })

  it('passes on an error that is not about the CDS code', () => {
    const directory = install('crashing', "exports.parse = { cdl () { throw new Error('crash') } }")
    assert.throws(() => parseForESLint('', { filePath: path.join(directory, 'a.cds') }), /^Error: crash$/)
  })

  it('says what to install when @sap/cds is missing', () => {
    fs.cpSync(path.join(__dirname, '..', 'lib'), path.join(root, 'plugin'), { recursive: true })
    const script = "require('./plugin/compiler').loadCompiler()"
    const { stderr } = spawnSync(process.execPath, ['-e', script], { cwd: root, encoding: 'utf8' })
    assert.match(stderr, /Cannot find @sap\/cds\. Install it in your project: npm install --save-dev @sap\/cds/)
  })
})
