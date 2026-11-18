'use strict'
const { plugin, ruleTester, cds } = require('./helpers')

const error = (element, definition, extra = {}) => ({ messageId: 'missingLength', data: { element, definition }, ...extra })

ruleTester().run('require-string-length', plugin.rules['require-string-length'], {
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
      price  : { currency : String; amount : Decimal; };
      notes  : Composition of many { key n : Integer; text : String; };
}`, {
      errors: [error('ID', 'Books'), error('tags', 'Books'), error('price.currency', 'Books'), error('notes.text', 'Books')]
    }),
    cds(`type Tags : many String;
extend Books with { note : String; }`, {
      errors: [error('Tags', 'Tags'), error('note', 'Books', { line: 2 })]
    })
  ]
})
