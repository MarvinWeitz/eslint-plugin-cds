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

describe('agent skill', () => {
  const root = path.join(__dirname, '..')
  const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))

  it('has a SKILL.md for each skill with a name that matches its folder and a description', () => {
    const skills = fs.readdirSync(path.join(root, 'skills'))
    assert.ok(skills.length > 0)
    for (const skill of skills) {
      const text = fs.readFileSync(path.join(root, 'skills', skill, 'SKILL.md'), 'utf8')
      const frontmatter = text.match(/^---\n([\s\S]*?)\n---\n/)
      assert.ok(frontmatter, `skills/${skill}/SKILL.md has no frontmatter`)
      const field = (key) => frontmatter[1].match(new RegExp(`^${key}: (.+)$`, 'm'))?.[1]
      assert.equal(field('name'), skill)
      assert.match(skill, /^[a-z0-9]+(-[a-z0-9]+)*$/)
      assert.ok(field('description')?.length <= 1024, `skills/${skill}/SKILL.md needs a description of at most 1024 characters`)
    }
  })

  it('ships the skills and rule docs in the package', () => {
    assert.ok(pkg.files.includes('skills/'))
    assert.ok(pkg.files.includes('docs/'))
  })

  it('has plugin manifests that match the package, so the cbs Agentic Marketplace can list it', () => {
    for (const file of ['plugin.json', '.claude-plugin/plugin.json']) {
      const manifest = readJson(file)
      assert.equal(manifest.name, 'eslint-plugin-cds', file)
      assert.equal(manifest.version, pkg.version, `${file}: raise "version" with package.json`)
      assert.equal(manifest.license, pkg.license, file)
    }
    assert.match(readJson('plugin.json').$schema, /^https:\/\/agent-plugins\.org\/schemas\/1\.\d+\.\d+\/plugin\.schema\.json$/)
  })

  it('has no marketplace of its own, which would replace the cbs catalog of the same name', () => {
    assert.ok(!fs.existsSync(path.join(root, '.claude-plugin', 'marketplace.json')))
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
