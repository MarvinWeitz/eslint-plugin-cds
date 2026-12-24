'use strict'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const cap = require('@sap/cds')
const { Linter } = require('eslint')
const { COMMON_DEFINITIONS } = require('../lib/common')
const plugin = require('..')

describe('model', () => {
  it('knows the definitions of @sap/cds/common as they are', () => {
    const { definitions } = cap.compile({ 'common.cds': fs.readFileSync(require.resolve('@sap/cds/common.cds'), 'utf8') })
    for (const [name, expected] of Object.entries(COMMON_DEFINITIONS)) {
      const actual = definitions[name]
      assert.equal(actual?.kind, expected.kind, name)
      assert.equal(actual.target, expected.target, name)
      const elements = { ...COMMON_DEFINITIONS[expected.includes?.[0]]?.elements, ...expected.elements }
      const isColumn = (key) => !['texts', 'localized'].includes(key)
      assert.deepEqual(Object.keys(actual.elements ?? {}).filter(isColumn).sort(), Object.keys(elements).sort(), name)
      for (const [key, element] of Object.entries(elements)) {
        assert.equal(!!actual.elements[key].key, !!element.key, `${name}:${key}`)
      }
    }
  })

  it('does not hang on types and keys that refer to each other', () => {
    const code = `type A : B; type B : A;
aspect X : Y {} aspect Y : X {}
entity E : X { key parent : Association to E; a : A; b : type of c; c : type of b; s : S; }
type S { s : S; }
@assert.unique.all: [parent, a, b, s] @UI.LineItem: [{ Value: a_x }, { Value: b_x }, { Value: s_s_s_x }]
entity F : E {}
entity V as select from E { key parent, s, count(*) as total : Integer } group by parent, b, s;`
    const messages = new Linter().verify(code, [plugin.configs.all], { filename: 'test.cds' })
    assert.ok(!messages.some(({ fatal }) => fatal), JSON.stringify(messages))
  })
})
