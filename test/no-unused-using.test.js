'use strict'
const { plugin, ruleTester, cds } = require('./helpers')
const { scanUsings } = require('../lib/rules/no-unused-using')
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')

const error = (alias, extra = {}) => ({ messageId: 'unusedUsing', data: { alias }, ...extra })

ruleTester().run('no-unused-using', plugin.rules['no-unused-using'], {
  valid: [
    cds(`using { cuid, managed as m, sap.common } from '@sap/cds/common';
entity Books : cuid, m { key ID : UUID; lang : common.Languages; }`),
    // a using only for its side effects imports no name
    cds(`using from './extensions';
entity Books { key ID : UUID; }`),
    // used as a type, an association target, a projection source, or by annotate and extend
    cds(`using { a.Type, a.Target, a.Source, a.Annotated, a.Extended } from './a';
entity Books { key ID : UUID; t : Type; x : Association to Target; }
entity V as projection on Source;
annotate Annotated with @title: 'A';
extend Extended with { note : String(10); }`),
    cds(`using a.Single from './a';
using a.Other as O from './a';
entity Books : Single { key ID : UUID; o : Composition of many O; }`),
    // a using in a comment or string is not a using
    cds(`// using { a.Commented } from './a';
@title: 'using { a.Quoted } from'
entity Books { key ID : UUID; }`)
  ],
  invalid: [
    cds(`using { cuid, managed, sap.common.CodeList } from '@sap/cds/common';
entity Books : cuid { key ID : UUID; }`, {
      errors: [
        error('managed', { line: 1, column: 15, endColumn: 22 }),
        error('CodeList', { line: 1, column: 24, endColumn: 43 })
      ]
    }),
    cds(`namespace test;
using a.Thing as T from './a';
entity Books { key ID : UUID; }`, { errors: [error('T', { line: 2, column: 7, endColumn: 19 })] }),
    cds(`using {
  a.Used,
  a.Unused
} from './a';
entity Books { key ID : UUID; u : Used; }`, { errors: [error('Unused', { line: 3, column: 3 })] })
  ]
})

describe('scanUsings', () => {
  it('reads every form of using', () => {
    const names = scanUsings(`USING { a.B as C, D } from 'x'; using E.F from 'y'; using ![odd name] from 'z';`)
      .map(({ name, alias }) => `${name}:${alias}`)
    assert.deepEqual(names, ['a.B:C', 'D:D', 'E.F:F', 'odd name:odd name'])
  })
})
