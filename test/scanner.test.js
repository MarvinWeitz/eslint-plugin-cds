'use strict'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { Linter } = require('eslint')
const { scan } = require('../lib/scanner')
const plugin = require('..')

const values = (code, type) => scan(code).filter((token) => token.type === type).map(({ value }) => value)

describe('scanner', () => {
  it('ends a string at the same place as the CDS compiler', () => {
    const literals = [
      "'it''s // no comment'",
      '`an escaped \\` and // no comment`',
      '`a backslash \\\\`',
      '```\nseveral lines with \\`\\`\\` and /* no comment */\n```',
      '`several\nlines`'
    ]
    for (const literal of literals) {
      const code = `@title: ${literal} // comment\nentity A { key ID : UUID; }`
      assert.deepEqual(values(code, 'String'), [literal])
      assert.deepEqual(values(code, 'LineComment'), [' comment'])
      assert.doesNotThrow(() => plugin.parsers.cds.parseForESLint(code), literal)
    }
  })

  it('reads single backticks in a text block, which @sap/cds 8 rejects', () => {
    const literal = '```\na ` b \\``` // no comment\n```'
    assert.deepEqual(values(`@title: ${literal} // comment`, 'String'), [literal])
  })

  it('reads delimited names', () => {
    assert.deepEqual(values('entity ![a ]] // b] { "c ""// d" : String; }', 'Word'), ['entity', 'a ] // b', 'c "// d', 'String'])
  })

  it('ends an unclosed literal at the end of its line, or of the file if it can span lines', () => {
    assert.deepEqual(values("'open\n// comment", 'LineComment'), [' comment'])
    assert.deepEqual(values('![open\n// comment', 'LineComment'), [' comment'])
    for (const open of ['`open', '```open', '/* open']) assert.deepEqual(values(`${open}\n// comment`, 'LineComment'), [])
  })

  it('finds eslint-disable after a string with an escaped backtick', () => {
    const code = '@title: `a \\` b`\nentity A {\n  key ID : UUID;\n  name : String; // eslint-disable-line\n}'
    assert.deepEqual(new Linter().verify(code, [plugin.configs.all], { filename: 'test.cds' }), [])
  })

  it('handles large strings and comments', () => {
    const large = '\\` '.repeat(500_000)
    assert.equal(scan(`\`${large}\` /*${large}*/ '${large.replaceAll('\\', '')}'`).length, 3)
  })
})
