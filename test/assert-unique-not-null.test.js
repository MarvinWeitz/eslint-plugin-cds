'use strict'
const { plugin, ruleTester, cds } = require('./helpers')

ruleTester().run('assert-unique-not-null', plugin.rules['assert-unique-not-null'], {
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
@assert.unique.byAuthor: [author.ID]
entity Books { key ID : UUID; author : Association to Authors not null; }`)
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
    // the foreign key author_ID is as nullable as the association, even though Authors.ID is a key
    cds(`entity Authors { key ID : UUID; }
@assert.unique.byAuthor: [author.ID]
entity Books { key ID : UUID; author : Association to Authors; }`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'author', annotation: '@assert.unique.byAuthor', entity: 'Books' } }]
    }),
    // an annotate in the same file counts too
    cds(`namespace test;
entity Codes { key ID : UUID; code : String; }
annotate Codes with @assert.unique.byCode: [code];`, {
      errors: [{ messageId: 'nullableUniqueElement', data: { element: 'code', annotation: '@assert.unique.byCode', entity: 'test.Codes' }, line: 2 }]
    })
  ]
})
