'use strict'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { Linter } = require('eslint')
const plugin = require('..')
const pkg = require('../package.json')

const lint = (code, config = plugin.configs.recommended) =>
  new Linter().verify(code, [config], { filename: 'models/test.cds' })

describe('plugin', () => {
  it('takes its name and version from package.json', () => {
    assert.deepEqual(plugin.meta, { name: pkg.name, version: pkg.version })
  })

  it('turns on every recommended rule in the recommended config and every rule in all', () => {
    const prefixed = (names) => names.map((name) => `@cbs-consulting/cds/${name}`).sort()
    const recommended = Object.keys(plugin.rules).filter((name) => plugin.rules[name].meta.docs.recommended)
    assert.deepEqual(Object.keys(plugin.configs.recommended.rules).sort(), prefixed(recommended))
    assert.deepEqual(Object.keys(plugin.configs.all.rules).sort(), prefixed(Object.keys(plugin.rules)))
  })

  it('documents every rule in docs/rules and the README', () => {
    const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8')
    for (const [name, rule] of Object.entries(plugin.rules)) {
      assert.ok(fs.existsSync(path.join(__dirname, '..', 'docs', 'rules', `${name}.md`)), `docs/rules/${name}.md is missing`)
      assert.ok(readme.includes(`docs/rules/${name}.md`), `README does not link docs/rules/${name}.md`)
      assert.ok(rule.meta.docs.url.endsWith(`docs/rules/${name}.md`))
    }
  })

  it('has a CHANGELOG entry for the version or an Unreleased section', () => {
    const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8')
    assert.match(changelog, new RegExp(`^## (Unreleased|${pkg.version.replace(/\./g, '\\.')} - \\d{4}-\\d{2}-\\d{2})$`, 'm'))
  })
})

describe('parser', () => {
  it('reports a CDS syntax error once, where it is', () => {
    const messages = lint('namespace test;\nentity X { key ID UUID }')
    assert.equal(messages.length, 1)
    assert.equal(messages[0].fatal, true)
    assert.equal(messages[0].line, 2)
    assert.equal(messages[0].column, 19)
  })

  it('lints files that import from @sap/cds/common', () => {
    assert.deepEqual(lint("using { cuid, managed } from '@sap/cds/common';\nentity Books : cuid, managed { title : String; }"), [])
  })

  it('honors eslint-disable comments in CDS files', () => {
    const code = `entity Codes { key ID : UUID; code : String; }
// eslint-disable-next-line @cbs-consulting/cds/assert-unique-not-null
annotate Codes with @assert.unique.byCode: [code];`
    assert.equal(lint(code.replace('// eslint-disable-next-line', '//')).length, 1)
    // the report sits on the element, so disable it there
    const onElement = `@assert.unique.byCode: [code]
entity Codes {
  key ID : UUID;
  code : String; // eslint-disable-line @cbs-consulting/cds/assert-unique-not-null
}`
    assert.deepEqual(lint(onElement), [])
  })

  it('does not take comment markers inside strings for comments', () => {
    const code = `entity Links {
  key ID : UUID;
  url : String default 'https://example.com/*x*/';
  note : String default 'it''s // not a comment';
}
/* block */ // line`
    const { ast } = plugin.parsers.cds.parseForESLint(code, { filePath: 'links.cds' })
    assert.deepEqual(ast.comments.map((c) => [c.type, c.value]), [['Block', ' block '], ['Line', ' line']])
  })
})
