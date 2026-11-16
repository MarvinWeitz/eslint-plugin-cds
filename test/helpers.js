'use strict'
const { describe, it } = require('node:test')
const { RuleTester } = require('eslint')
const plugin = require('..')

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

/** A RuleTester that lints CDS with the plugin's parser. Test cases are linted as `test.cds`. */
function ruleTester () {
  return new RuleTester({
    files: ['**/*.cds'],
    languageOptions: { parser: plugin.parsers.cds }
  })
}

/** Builds valid/invalid cases with the `.cds` file name the plugin needs. */
const cds = (code, extra = {}) => ({ code, filename: 'test.cds', ...extra })

module.exports = { plugin, ruleTester, cds }
