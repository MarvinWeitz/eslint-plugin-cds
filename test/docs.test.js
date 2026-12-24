'use strict'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { Linter } = require('eslint')
const { plugin, compile } = require('./helpers')

const root = path.join(__dirname, '..')
const read = (...file) => fs.readFileSync(path.join(root, ...file), 'utf8')
const cdsBlocks = (markdown) => [...markdown.matchAll(/^```cds\n(.*?)^```/gms)].map(([, code]) => code).join('\n')

describe('rule pages', () => {
  for (const name of Object.keys(plugin.rules)) {
    const examples = read('docs', 'rules', `${name}.md`).split('\n## Examples\n')[1].split('\n## ')[0]
    const [setup, incorrect, correct] = examples.split(/^(?:Incorrect|Correct):$/m).map(cdsBlocks)
    const { plugins, languageOptions } = plugin.configs.all
    const config = { files: ['**/*.cds'], plugins, languageOptions, rules: { [`@cbs-consulting/cds/${name}`]: 'error' } }
    const lint = (code) => new Linter().verify(code, [config], { filename: 'test.cds' })

    it(`${name}: reports the marked lines of the incorrect example`, () => {
      const code = setup + incorrect
      assert.doesNotThrow(() => compile(code))
      const marked = code.split('\n').flatMap((line, index) => (line.includes('❌') ? [index + 1] : []))
      assert.ok(marked.length > 0)
      assert.deepEqual(lint(code).map(({ line }) => line), marked)
    })

    it(`${name}: accepts the correct example`, () => {
      assert.doesNotThrow(() => compile(setup + correct))
      assert.deepEqual(lint(setup + correct), [])
    })
  }
})

describe('bug report form', () => {
  it('lists every rule', () => {
    const form = read('.github', 'ISSUE_TEMPLATE', 'bug_report.yml')
    for (const name of Object.keys(plugin.rules)) assert.match(form, new RegExp(`^ +- ${name}$`, 'm'))
  })
})
