'use strict'
const { testRule, cds } = require('./helpers')

testRule('assert-unique-not-null', {
  valid: [
    cds(`namespace test;
@assert.unique.byCode: [code]
@assert.unique.byBoth: [code, locale]
entity Codes {
  key ID     : UUID;
      code   : String(20) not null;
      locale : String(5) not null;
}`),
    // keys are never null
    cds(`@assert.unique.byKey: [ID]
entity Codes { key ID : UUID; }`),
    // elements from includes are defined elsewhere and are not checked
    cds(`using { managed } from '@sap/cds/common';
@assert.unique.byCreator: [createdBy]
entity Books : managed { key ID : UUID; }`),
    cds(`entity Authors { key ID : UUID; }
@assert.unique.byAuthor: [author]
entity Books { key ID : UUID; author : Association to Authors not null; }`),
    // a type can be not null, also through another type or type of
    cds(`type Code : String(10) not null;
type CountryCode : Code;
@assert.unique.byCode: [code, country, copy]
entity Codes { key ID : UUID; code : Code; country : CountryCode; copy : type of code; }`),
    // a type from another file can be not null too
    cds(`using { my.Code } from './types';
@assert.unique.byCode: [code]
entity Codes { key ID : UUID; code : Code; }`, { files: { 'types.cds': 'namespace my; type Code : String(10);' } }),
    // a structure is as many columns as it has elements
    cds(`@assert.unique.byPlace: [address.zip, position]
entity Shops {
  key ID       : UUID;
      address  : { zip : String(10) not null; street : String(100); };
      position : { x : Integer not null; y : Integer not null; };
}`),
    // an entity can replace the constraint of its aspect
    cds(`@assert.unique.byCode: [code]
aspect Coded { code : String(10); name : String(10) not null; }
@assert.unique.byCode: [name]
entity Codes : Coded { key ID : UUID; }`),
    // a view has no table and so no constraint
    cds(`entity Codes { key ID : UUID; code : String(10); }
@assert.unique.byCode: [code]
entity View as projection on Codes;`)
  ],
  invalid: [
    cds(`namespace test;
@assert.unique.byCode: [code]
@assert.unique.byBoth: [code, locale]
entity Codes {
  key ID     : UUID;
      code   : String(20);
      locale : String(5) not null;
}`, {
      errors: [
        { messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byCode', entity: 'test.Codes' }, line: 6, column: 7 },
        { messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byBoth', entity: 'test.Codes' }, line: 6, column: 7 }
      ]
    }),
    // the foreign key author_ID is as nullable as the association
    cds(`entity Authors { key ID : UUID; }
@assert.unique.byAuthor: [author]
entity Books { key ID : UUID; author : Association to Authors; }`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'author', annotation: '@assert.unique.byAuthor', entity: 'Books' } }]
    }),
    // Currency is an association from @sap/cds/common
    cds(`using { Currency } from '@sap/cds/common';
@assert.unique.byCurrency: [currency]
entity Rates { key ID : UUID; currency : Currency; }`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'currency', annotation: '@assert.unique.byCurrency', entity: 'Rates' } }]
    }),
    // null on the element overrides the type
    cds(`type Code : String(10) not null;
@assert.unique.byCode: [code]
entity Codes { key ID : UUID; code : Code null; }`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byCode', entity: 'Codes' } }]
    }),
    // not null on a structure doesn't make its elements not null
    cds(`@assert.unique.byStreet: [address.street]
@assert.unique.byAddress: [address]
entity Shops {
  key ID      : UUID;
      address : { zip : String(10) not null; street : String(100); } not null;
}`, {
      errors: [
        { messageId: 'nullableUniqueElement', data: { element: 'address.street', annotation: '@assert.unique.byStreet', entity: 'Shops' }, line: 5, column: 46, endColumn: 52 },
        { messageId: 'nullableUniqueElement', data: { element: 'address.street', annotation: '@assert.unique.byAddress', entity: 'Shops' }, line: 5 }
      ]
    }),
    // elements and constraints of an aspect belong to the entities that include it
    cds(`aspect Coded { code : String(10); }
@assert.unique.byCode: [code]
entity Codes : Coded { key ID : UUID; }`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byCode', entity: 'Codes' }, line: 1, column: 16 }]
    }),
    cds(`@assert.unique.byCode: [code]
aspect Coded { code : String(10); }
entity Codes : Coded { key ID : UUID; }
entity MoreCodes : Coded { key ID : UUID; }`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byCode', entity: 'Codes' }, line: 2, column: 16 }]
    }),
    // extend can add both the constraint and the element
    cds(`entity Codes { key ID : UUID; code : String(10); }
extend Codes with @assert.unique.byCode: [code, locale];
extend Codes with { locale : String(5); }`, {
      errors: [
        { messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byCode', entity: 'Codes' }, line: 1 },
        { messageId: 'nullableUniqueElement', data: { element: 'locale', annotation: '@assert.unique.byCode', entity: 'Codes' }, line: 3 }
      ]
    }),
    // an annotate in the same file counts too
    cds(`namespace test;
entity Codes { key ID : UUID; code : String; }
annotate Codes with @assert.unique.byCode: [code];`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byCode', entity: 'test.Codes' }, line: 2 }]
    })
  ]
})
