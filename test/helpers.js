'use strict'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const cap = require('@sap/cds')
const { RuleTester } = require('eslint')
const plugin = require('..')

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const common = fs.readFileSync(require.resolve('@sap/cds/common.cds'), 'utf8')

/** Builds the SQL for CDS code, and throws if CAP rejects it. `files` has the imported files as `{ 'other.cds': code }`. */
function compile (code, files = {}) {
  const csn = cap.compile({ 'common.cds': common, 'test.cds': code, ...files })
  return cap.compile.to.sql(csn, { dialect: 'hana' })
}

/**
 * Tests a rule with ESLint's RuleTester and the plugin's parser. The CDS compiler has to accept
 * every test case too, so the tests can't pass with code that CAP rejects. A case can have `files`
 * with the code of the files it imports.
 */
function testRule (name, { valid, invalid }) {
  const lint = ({ files, ...testCase }) => ({ filename: 'test.cds', ...testCase })
  new RuleTester({
    files: ['**/*.cds'],
    languageOptions: { parser: plugin.parsers.cds }
  }).run(name, plugin.rules[name], { valid: valid.map(lint), invalid: invalid.map(lint) })

  describe(`${name} test cases`, () => {
    for (const { code, files } of [...valid, ...invalid]) {
      it(`compiles ${code}`, () => assert.doesNotThrow(() => compile(code, files)))
    }
  })
}

/** A test case with CDS code and, for example, its `errors` or `files`. */
const cds = (code, extra = {}) => ({ code, ...extra })

module.exports = { plugin, compile, testRule, cds }
