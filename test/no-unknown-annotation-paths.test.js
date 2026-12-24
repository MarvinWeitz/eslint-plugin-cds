'use strict'
const { testRule, cds } = require('./helpers')

const books = `entity Authors { key ID : UUID; name : String(100); }
entity Books {
  key ID     : UUID;
      title  : String(100);
      descr  : String(1000);
      author : Association to Authors;
}`

testRule('no-unknown-annotation-paths', {
  valid: [
    cds(`${books}
annotate Books with @UI.LineItem: [
  { Value: title },
  { Value: author.name },
  { Value: author_ID },
  { $Type: 'UI.DataFieldForAction', Action: 'S.doSomething' }
] @UI.HeaderInfo: { Title: { Value: title }, Description: { Value: $self.descr } }
  @UI.Facets: [{ $Type: 'UI.ReferenceFacet', Target: '@UI.FieldGroup#Main' }] {
  title @Common.Text: descr @UI.Hidden: IsActiveEntity;
};`),
    // annotations in front of the entity, on its elements, and with expressions
    cds(`@UI.LineItem: [{ Value: title }]
entity Books {
  key ID    : UUID;
  @Common.Text: descr
  title : String(100);
  descr : String(1000) @Core.Computed: (title || 'x');
}`),
    // elements from @sap/cds/common aspects and from local aspects
    cds(`using { cuid, managed } from '@sap/cds/common';
aspect Named { name : String(100); }
@UI.LineItem: [{ Value: ID }, { Value: name }, { Value: createdAt }, { Value: modifiedBy }]
entity Books : cuid, managed, Named { title : String(100); }`),
    // entities with includes from other files are skipped
    cds(`using { other.Aspect } from './other';
@UI.LineItem: [{ Value: anything }]
entity Books : Aspect { key ID : UUID; }`, { files: { 'other.cds': 'namespace other; aspect Aspect { anything : String; }' } }),
    // targets in other files are skipped
    cds(`using { CatalogService } from './srv';
annotate CatalogService.Books with @UI.LineItem: [{ Value: anything }];`, { files: { 'srv.cds': 'service CatalogService { entity Books { anything : String; } }' } }),
    // views and projections
    cds(`${books}
entity V as select from Books { key ID, title as name, author };
annotate V with @UI.LineItem: [{ Value: name }, { Value: author_ID }];
entity P as projection on Books;
annotate P with @UI.LineItem: [{ Value: descr }];
entity W as select from Books { *, author.name as authorName } excluding { descr };
annotate W with @UI.LineItem: [{ Value: authorName }, { Value: title }];`),
    // views whose elements the file doesn't show are skipped
    cds(`using { other.Source } from './other';
entity V as projection on Source;
annotate V with @UI.LineItem: [{ Value: anything }];`, { files: { 'other.cds': 'namespace other; entity Source { anything : String; }' } }),
    // associations that come from a type, also one of @sap/cds/common, have foreign keys
    cds(`using { Currency } from '@sap/cds/common';
using { my.Ref as Imported } from './types';
entity Authors { key ID : UUID; }
type Ref : Association to Authors;
entity Books {
  key ID       : UUID;
      price    : Decimal @Measures.ISOCurrency: currency_code;
      currency : Currency;
      author   : Ref;
      editor   : type of author;
      reader   : Imported;
}
annotate Books with @UI.LineItem: [{ Value: author_ID }, { Value: editor_ID }, { Value: reader_ID }];`, {
      files: { 'types.cds': 'namespace my; entity Readers { key ID : UUID; } type Ref : Association to Readers;' }
    }),
    // structures are flattened
    cds(`using { Country } from '@sap/cds/common';
type Address { street : String; country : Country; geo { lat : Decimal; } }
entity Shops { key ID : UUID; address : Address; size { width : Integer; } }
annotate Shops with @UI.LineItem: [
  { Value: address_street }, { Value: address_country_code }, { Value: address_geo_lat }, { Value: size_width }, { Value: size.width }
];`),
    // elements that the same file adds with extend
    cds(`using { managed } from '@sap/cds/common';
${books}
extend Books with { subtitle : String; size { width : Integer; } };
extend Books with managed;
extend Books with { extend size with { height : Integer; } };
annotate Books with @UI.LineItem: [{ Value: subtitle }, { Value: createdAt }, { Value: size_height }];
entity P as projection on Books { ID };
extend projection P with { title };
annotate P with @UI.LineItem: [{ Value: title }];`),
    // an aspect can name elements of the entities that include it
    cds(`aspect Titled @(UI.HeaderInfo: { Title: { Value: title } }) { note : String @Common.Text: descr; }
entity Books : Titled { key ID : UUID; title : String; descr : String; }
aspect Unused @(UI.HeaderInfo: { Title: { Value: anything } }) { note : String; }`),
    // an entity can replace the annotation of its aspect
    cds(`aspect Titled @(UI.HeaderInfo.Title.Value: title) { note : String @Common.Text: descr; }
@UI.HeaderInfo.Title.Value: name
entity Books : Titled { key ID : UUID; name : String; }
annotate Books with { note @Common.Text: name };`),
    // the first branch of a UNION names the elements
    cds(`${books}
@UI.LineItem: [{ Value: name }]
entity Both as select from Books { ID, title as name } union select from Books { ID, descr };`),
    // values that look like paths but have a meaning of their own
    cds(`entity Books {
  key ID    : UUID;
      title : String  @Search.ranking: HIGH;
      stock : Integer @assert.range: [0, _];
}`),
    // value lists name properties of the value list entity
    cds(`${books}
annotate Books with {
  author @Common.ValueList: {
    entity: Authors,
    CollectionPath: Authors,
    Parameters: [{ $Type: 'Common.ValueListParameterInOut', LocalDataProperty: author_ID, ValueListProperty: 'ID' }]
  };
};`)
  ],
  invalid: [
    // flattened names are checked against the elements of a structure
    cds(`entity Shops { key ID : UUID; address { street : String; } }
annotate Shops with @UI.LineItem: [{ Value: address_stret }];`, {
      errors: [{ messageId: 'unknownPath', data: { annotation: '@UI.LineItem', path: 'address_stret', entity: 'Shops', element: 'address_stret' }, line: 2, column: 45 }]
    }),
    // an aspect is checked with each entity that includes it, and reported once
    cds(`aspect Titled @(UI.HeaderInfo: { Title: { Value: titel } }) { note : String @Common.Text: descr; }
entity Books : Titled { key ID : UUID; title : String; descr : String; }
entity Films : Titled { key ID : UUID; title : String; }`, {
      errors: [
        { messageId: 'unknownPath', data: { annotation: '@UI.HeaderInfo.Title.Value', path: 'titel', entity: 'Books', element: 'titel' }, line: 1, column: 50 },
        { messageId: 'unknownPath', data: { annotation: "@Common.Text of 'note'", path: 'descr', entity: 'Films', element: 'descr' }, line: 1, column: 91 }
      ]
    }),
    // annotations in an extend statement
    cds(`${books}
extend Books with @(UI.LineItem: [{ Value: titel }]) { subtitle : String @Common.Text: descrr; };`, {
      errors: [
        { messageId: 'unknownPath', data: { annotation: '@UI.LineItem', path: 'titel', entity: 'Books', element: 'titel' }, line: 8 },
        { messageId: 'unknownPath', data: { annotation: "@Common.Text of 'subtitle'", path: 'descrr', entity: 'Books', element: 'descrr' }, line: 8 }
      ]
    }),
    cds(`${books}
annotate Books with @UI.LineItem: [{ Value: title }, { Value: titel }];`, {
      errors: [{ messageId: 'unknownPath', data: { annotation: '@UI.LineItem', path: 'titel', entity: 'Books', element: 'titel' }, line: 8, column: 63, endColumn: 68 }]
    }),
    cds(`@UI.HeaderInfo: { Title: { Value: tittle } }
entity Books {
  key ID     : UUID;
      title  : String(100);
      descr  : String(1000) @Common.Text: $self.nope;
}`, {
      errors: [
        { messageId: 'unknownPath', data: { annotation: '@UI.HeaderInfo.Title.Value', path: 'tittle', entity: 'Books', element: 'tittle' }, line: 1 },
        { messageId: 'unknownPath', data: { annotation: "@Common.Text of 'descr'", path: '$self.nope', entity: 'Books', element: 'nope' }, line: 5 }
      ]
    }),
    // a path through an unknown association
    cds(`${books}
annotate Books with { title @Common.Text: autor.name; };`, {
      errors: [{ messageId: 'unknownPath', data: { annotation: "@Common.Text of 'title'", path: 'autor.name', entity: 'Books', element: 'autor' }, line: 8 }]
    }),
    // excluded elements are gone from the projection
    cds(`${books}
entity P as projection on Books excluding { descr };
annotate P with @UI.LineItem: [{ Value: descr }];`, {
      errors: [{ messageId: 'unknownPath', data: { annotation: '@UI.LineItem', path: 'descr', entity: 'P', element: 'descr' }, line: 9 }]
    }),
    cds(`namespace test;
using { cuid } from '@sap/cds/common';
entity Books : cuid { title : String(100); }
annotate Books with @UI.SelectionFields: [title, createdAt];`, {
      errors: [{ messageId: 'unknownPath', data: { annotation: '@UI.SelectionFields', path: 'createdAt', entity: 'test.Books', element: 'createdAt' }, line: 4 }]
    })
  ]
})
