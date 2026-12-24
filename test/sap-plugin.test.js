'use strict'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { Linter } = require('eslint')
const sap = require('@sap/eslint-plugin-cds')
const plugin = require('..')

// Breaks one rule of each plugin.
const code = `@assert.unique.byCode: [code]
entity Codes {
  key $id  : UUID;
      code : String(10);
}`

const unique = '@cbs-consulting/cds/assert-unique-not-null'
const dollar = '@sap/cds/no-dollar-prefixed-names'
const lint = (configs, text, filename = 'test.cds') =>
  new Linter().verify(text, configs, { filename }).map(({ ruleId, line, message }) => ({ ruleId, line, message }))
const lines = (messages) => messages.map(({ ruleId, line }) => [ruleId, line]).sort()

const orders = {
  "SAP's config last": [plugin.configs.recommended, sap.configs.recommended],
  "this plugin's config last": [sap.configs.recommended, plugin.configs.recommended]
}

for (const [order, configs] of Object.entries(orders)) {
  describe(`next to @sap/eslint-plugin-cds, ${order}`, () => {
    it('reports the findings of both plugins', () => {
      assert.deepEqual(lines(lint(configs, code)), [[unique, 4], [dollar, 3]])
    })

    it('honors eslint-disable comments', () => {
      const withComment = (comment) => code.replace('String(10);', `String(10); ${comment}`)
      const off = [
        withComment('// eslint-disable-line'),
        withComment(`// eslint-disable-line some/rule, ${unique} -- codes are optional`),
        code.replace('      code', `      // eslint-disable-next-line ${unique}\n      code`),
        `/* eslint-disable ${unique} */\n${code}`
      ]
      for (const text of off) assert.ok(!lint(configs, text).some(({ ruleId }) => ruleId === unique), text)

      const on = [
        withComment('// eslint-disable-line some/rule'),
        withComment('// eslint-disable'),
        `/* eslint-disable ${unique} */\n/* eslint-enable */\n${code}`,
        `${code}\n/* eslint-disable ${unique} */`
      ]
      for (const text of on) assert.ok(lint(configs, text).some(({ ruleId }) => ruleId === unique), text)
    })

    it('reports a CDS error once, where it is', () => {
      const messages = lint(configs, 'namespace test;\nentity X { key ID UUID }')
      assert.equal(messages.length, 1)
      assert.equal(messages[0].line, 2)
      assert.match(messages[0].message, /^Parsing error: /)
    })
  })
}

describe('files of other languages', () => {
  it('are not parsed as CDS', () => {
    const { plugins, rules } = plugin.configs.all
    assert.deepEqual(lint([{ plugins, rules }], 'const answer = 42', 'test.js'), [])
  })
})
