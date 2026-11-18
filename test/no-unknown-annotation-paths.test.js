'use strict'
const { plugin, ruleTester, cds } = require('./helpers')

const books = `entity Authors { key ID : UUID; name : String(100); }
entity Books {
  key ID     : UUID;
      title  : String(100);
      descr  : String(1000);
      author : Association to Authors;
}`

ruleTester().run('no-unknown-annotation-paths', plugin.rules['no-unknown-annotation-paths'], {
  valid: [
    cds(`${books}
annotate Books with @UI.LineItem: [
  { Value: title },
  { Value: author.name },
  { Value: author_ID },
  { $Type: 'UI.DataFieldForAction', Action: 'S.doSomething' }
] @UI.HeaderInfo: { Title: { Value: title }, Description: { Value: $self.descr } }
  @UI.Facets: [{ $Type: 'UI.ReferenceFacet', Target: '@UI.FieldGroup#Main' }] {
  title @Common.Text: descr @UI.Hidden: (IsActiveEntity = false);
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
entity Books : Aspect { key ID : UUID; }`),
    // targets in other files are skipped
    cds(`using { CatalogService } from './srv';
annotate CatalogService.Books with @UI.LineItem: [{ Value: anything }];`),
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
annotate V with @UI.LineItem: [{ Value: anything }];`),
    // value lists name properties of the value list entity
    cds(`${books}
annotate Books with {
  author @Common.ValueList: {
    CollectionPath: 'Authors',
    Parameters: [{ $Type: 'Common.ValueListParameterInOut', LocalDataProperty: author_ID, ValueListProperty: 'ID' }]
  };
};`)
  ],
  invalid: [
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
