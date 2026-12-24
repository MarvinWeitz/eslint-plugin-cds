'use strict'
const { testRule, cds } = require('./helpers')
const { scanUsings } = require('../lib/rules/no-unused-using')
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')

const error = (alias, extra = {}) => ({ messageId: 'unusedUsing', data: { alias, from: "'./a'" }, ...extra })
const onlyImport = (alias, extra = {}) => ({ ...error(alias, extra), messageId: 'unusedFile' })

const files = { 'a.cds': 'namespace a; type Thing : String; type Used : String; type Unused : String;' }

testRule('no-unused-using', {
  valid: [
    cds(`using { cuid, managed as m, sap.common } from '@sap/cds/common';
entity Books : cuid, m { key ID : UUID; lang : Association to common.Languages; }`),
    // a using only for its side effects imports no name
    cds(`using from './extensions';
entity Books { key ID : UUID; }`, { files: { 'extensions.cds': '' } }),
    // used as a type, an association target, a projection source, or by annotate and extend
    cds(`using { a.Type, a.Target, a.Source, a.Annotated, a.Extended } from './a';
entity Books { key ID : UUID; t : Type; x : Association to Target; }
entity V as projection on Source;
annotate Annotated with @title: 'A';
extend Extended with { note : String(10); }`, {
      files: { 'a.cds': 'namespace a; type Type : String; entity Target { key ID : UUID; } entity Source { key ID : UUID; } entity Annotated { key ID : UUID; } entity Extended { key ID : UUID; }' }
    }),
    cds(`using a.Single from './a';
using a.Other as O from './a';
entity Books : Single { key ID : UUID; o : Composition of many O; }`, {
      files: { 'a.cds': 'namespace a; aspect Single {} aspect Other { key ID : UUID; }' }
    }),
    // both names of one definition are used
    cds(`using { a.Thing, a.Thing as T } from './a';
entity Books { key ID : UUID; one : Thing; two : T; }`, { files }),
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
entity Books { key ID : UUID; }`, { files, errors: [onlyImport('T', { line: 2, column: 7, endColumn: 19 })] }),
    cds(`using {
  a.Used,
  a.Unused
} from './a';
entity Books { key ID : UUID; u : Used; }`, { files, errors: [error('Unused', { line: 3, column: 3 })] }),
    // the file stays in the model through another statement
    cds(`using { a.Thing } from './a';
using from './a';
entity Books { key ID : UUID; }`, { files, errors: [error('Thing')] }),
    // several statements, but none of them uses anything from the file
    cds(`using { a.Thing, a.Used } from './a';
using { a.Unused } from './a';
entity Books { key ID : UUID; }`, { files, errors: [onlyImport('Thing'), onlyImport('Used'), onlyImport('Unused')] }),
    // a second name for a definition, which is used under one name only
    cds(`using { a.Thing, a.Thing as T } from './a';
entity Books { key ID : UUID; t : Thing; }`, { files, errors: [error('T', { line: 1, column: 18, endColumn: 30 })] }),
    cds(`using { a.Thing, a.Thing as T } from './a';
entity Books { key ID : UUID; t : T; }`, { files, errors: [error('Thing', { line: 1, column: 9 })] })
  ]
})

describe('scanUsings', () => {
  it('reads every form of using', () => {
    const { usings } = scanUsings(`USING { a.B as C, D } from 'x'; using E.F from 'y'; using ![odd name] from 'z'; using from 'w'; using G;`)
    assert.deepEqual(
      usings.map(({ from, imports }) => [from, ...imports.map(({ name, alias }) => `${name}:${alias}`)]),
      [["'x'", 'a.B:C', 'D:D'], ["'y'", 'E.F:F'], ["'z'", 'odd name:odd name'], ["'w'"], [undefined, 'G:G']]
    )
  })
})
