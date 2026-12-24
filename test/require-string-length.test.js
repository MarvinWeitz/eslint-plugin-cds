'use strict'
const { testRule, cds } = require('./helpers')

const error = (element, definition, extra = {}) => ({ messageId: 'missingLength', data: { element, definition }, ...extra })

testRule('require-string-length', {
  valid: [
    cds(`entity Books {
  key ID    : UUID;
      title : String(100);
      notes : LargeString;
      tags  : many String(20);
}`),
    // elements typed with a String type are checked on the type
    cds(`type Name : String(50);
entity Authors { key ID : UUID; name : Name; }`),
    // parameters of actions and functions are not stored
    cds(`service S { action rate(comment : String) returns String; }`),
    // views and projections take the length of their source
    cds(`entity Books { key ID : UUID; title : String(100); }
entity V as select from Books { title, cast(title as String) as t };`),
    // virtual elements and those calculated on read have no column, and arrays share a large one
    cds(`entity Books {
  key ID    : UUID;
      title : String(100);
      virtual status : String;
      shout : String = upper(title);
      tags  : many String;
      links : many { url : String; };
}
type Tags : many String;`),
    // without a table there are no columns
    cds(`@cds.persistence.skip
entity Remote { key ID : UUID; name : String; items : Composition of many { key pos : Integer; text : String; }; }
extend Remote with { note : String; }
entity Existing { key ID : UUID; name : String; }
annotate Existing with @cds.persistence.exists;`),
    // events are not stored either
    cds(`event Changed { note : String; }`)
  ],
  invalid: [
    cds(`entity Books {
  key ID    : UUID;
      title : String;
}`, { errors: [error('title', 'Books', { line: 3, column: 7, endColumn: 12 })] }),
    cds(`namespace test;
type Name : String;
aspect Named { name : localized String; }`, {
      errors: [error('test.Name', 'test.Name', { line: 2 }), error('name', 'test.Named', { line: 3 })]
    }),
    // many, structured elements and inline compositions
    cds(`entity Books {
  key ID     : String;
      tags   : many String;
      shout  : String = upper(ID) stored;
      price  : { currency : String; amount : Decimal; };
      notes  : Composition of many { key n : Integer; text : String; };
}`, {
      errors: [error('ID', 'Books'), error('shout', 'Books'), error('price.currency', 'Books'), error('notes.text', 'Books')]
    }),
    cds(`using { my.Books } from './books';
extend Books with { note : String; }`, {
      files: { 'books.cds': 'namespace my; entity Books { key ID : UUID; }' },
      errors: [error('note', 'my.Books', { line: 2 })]
    }),
    // with 'if-unused' there is a table when something uses the entity
    cds(`@cds.persistence.skip: 'if-unused'
entity Codes { key code : String; }`, {
      errors: [error('code', 'Codes')]
    })
  ]
})
