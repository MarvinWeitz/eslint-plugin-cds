'use strict'
const { testRule, cds } = require('./helpers')

const orders = `namespace test;
entity Orders {
  key ID       : UUID;
  key OrderNo  : String(10);
      customer : String;
      price    : Decimal(10, 2);
}
`

const books = `entity Authors { key ID : UUID; name : String; }
entity Books {
  key ID     : UUID;
      title  : String;
      author : Association to Authors;
      size   : { width : Integer; height : Integer; };
      stock  : Integer;
}
`

testRule('group-by-matches-keys', {
  valid: [
    cds(`${orders}
entity Totals as select from Orders as o {
  key o.ID,
  key o.OrderNo,
      sum(o.price) as total
} group by o.ID, o.OrderNo;`),
    // the alias, the entity name and no qualifier name the same column
    cds(`${orders}
entity Totals as select from Orders {
  key ID,
      count(*) as orders : Integer
} group by Orders.ID;`),
    cds(`${orders}
entity Totals as select from Orders as o {
  key o.ID as OrderID,
      max(o.price) as highest
} group by o.ID;`),
    // without GROUP BY there is nothing to compare
    cds(`${orders}
entity Plain as select from Orders as o { key o.ID, o.customer };`),
    // with * the keys come from the source and are not known here
    cds(`${orders}
entity Star as select from Orders as o { *, sum(o.price) as total } group by o.ID;`),
    // without an explicit key, the view takes the key of its source, or has none
    cds(`${orders}
entity Inherited as select from Orders { ID, OrderNo, sum(price) as total } group by ID, OrderNo;
entity NoKey as select from Orders { customer, sum(price) as total } group by customer;`),
    // the key contains the key of Orders, so it decides the other grouped columns
    cds(`${orders}
entity Totals as select from Orders {
  key ID, key OrderNo, customer, sum(price) as total
} group by ID, OrderNo, customer;`),
    // so does an association in the key for the columns of its target
    cds(`${books}
entity V as select from Books { key author.ID, author.name, count(*) as books : Integer }
  group by author.ID, author.name;
entity W as select from Books { key author, author.name, count(*) as books : Integer }
  group by author, author.name;`),
    // the file doesn't show the key of an imported entity
    cds(`using { my.Orders } from './orders';
entity Totals as select from Orders { key ID, customer, sum(price) as total } group by ID, customer;`, {
      files: { 'orders.cds': 'namespace my; entity Orders { key ID : UUID; customer : String; price : Integer; }' }
    }),
    // a part of the key that is compared with a constant doesn't need to be in the key of the view
    cds(`entity Texts { key ID : UUID; key locale : String(5); title : String; pages : Integer; }
entity German as select from Texts { key ID, title, sum(pages) as total } where locale = 'de' group by ID, title;`),
    // an association is its foreign keys, and a structure its elements
    cds(`${books}
entity A as select from Books { key author, sum(stock) as total } group by author.ID;
entity B as select from Books { key author.ID, sum(stock) as total } group by author;
entity C as select from Books { key size, sum(stock) as total } group by size.width, size.height;
entity D as select from Books { key author.{ ID, name }, sum(stock) as total } group by author.ID, author.name;`),
    // constants, parameters and variables are the same for all rows
    cds(`${orders}
entity Totals(year : Integer) as select from Orders {
  key ID,
  key OrderNo,
      :year    as year,
      'EUR'    as currency : String,
      $now     as at,
      $user.id as reader,
      sum(price) as total
} group by ID, OrderNo;`),
    // an association with an on condition has no column
    cds(`entity Orders { key ID : UUID; price : Integer; items : Composition of many Items on items.order = $self; }
entity Items { key ID : UUID; order : Association to Orders; }
entity Totals as select from Orders { key ID, items, sum(price) as total } group by ID;`),
    // expressions of grouped columns, grouped expressions and aggregates inside expressions
    cds(`${orders}
entity Totals as select from Orders {
  key customer,
      upper(customer) as shout : String,
      coalesce(sum(price), 0) as total : Decimal,
      sum(price) / count(*) as average : Decimal
} group by customer;
entity ByInitial as select from Orders {
  key substring(customer, 0, 1) as initial : String,
      sum(price) as total
} group by substring(customer, 0, 1);`),
    // in a join, a column can be written with and without its source
    cds(`${books}
entity V as select from Books as b join Authors as a on b.author.ID = a.ID {
  key title, a.name, sum(b.stock) as total
} group by b.title, a.name;`),
    // the key comes from the first branch of a UNION
    cds(`${orders}
entity Both as select from Orders { key ID, sum(price) as total } group by ID
  union all select from Orders { ID, sum(price) as total } group by ID;`),
    // $projection names a column of the view
    cds(`${orders}
entity Totals as select from Orders { key customer as name, sum(price) as total } group by $projection.name;`),
    // imports are not resolved, so a file that uses @sap/cds/common still lints
    cds(`using { managed } from '@sap/cds/common';
${orders}
entity Totals as select from Orders as o { key o.customer, sum(o.price) as total } group by o.customer;`)
  ],
  invalid: [
    cds(`${orders}
entity Totals as select from Orders as o {
  key o.ID,
  key o.OrderNo,
      sum(o.price) as total
} group by o.ID;`, {
      errors: [{ messageId: 'missingKeyInGroupBy', data: { column: 'o.OrderNo', entity: 'test.Totals' }, line: 11, column: 7, endColumn: 16 }]
    }),
    cds(`${orders}
entity Totals as select from Orders as o {
  key o.OrderNo,
      o.customer,
      sum(o.price) as total
} group by o.OrderNo,
           o.customer;`, {
      errors: [{ messageId: 'nonKeyInGroupBy', line: 14, column: 12, endColumn: 22 }]
    }),
    cds(`${orders}
entity Totals as select from Orders as o {
  key o.ID,
      count(*) as orders : Integer
} group by o.ID, o.customer;`, {
      errors: [{ messageId: 'unselectedInGroupBy', data: { column: 'o.customer', entity: 'test.Totals' }, line: 12, column: 18 }]
    }),
    cds(`${orders}
entity Totals as select from Orders as o {
  key o.ID,
      o.customer,
      sum(o.price) as total
} group by o.ID;`, {
      errors: [{ messageId: 'ungroupedColumn', line: 11, column: 7 }]
    }),
    // each branch of a UNION is checked
    cds(`${orders}
entity Both as select from Orders as o { key o.ID, sum(o.price) as total } group by o.ID
  union select from Orders as p { key p.ID, key p.OrderNo, sum(p.price) as total } group by p.ID;`, {
      errors: [{ messageId: 'ungroupedColumn', data: { column: 'p.OrderNo', entity: 'test.Both' } }]
    }),
    // a projection can group too
    cds(`${orders}
entity Totals as projection on Orders {
  key ID,
  key OrderNo,
      sum(price) as total
} group by ID;`, {
      errors: [{ messageId: 'missingKeyInGroupBy', data: { column: 'OrderNo', entity: 'test.Totals' }, line: 11, column: 7 }]
    }),
    cds(`${orders}
entity Totals as projection on Orders { key customer, sum(price) as total } group by customer, ID;`, {
      errors: [{ messageId: 'unselectedInGroupBy', data: { column: 'ID', entity: 'test.Totals' }, line: 9, column: 96 }]
    }),
    // a column that is neither grouped nor aggregated is wrong without a key too, and in an expression
    cds(`${orders}
entity Totals as select from Orders { customer, sum(price) as total } group by ID;
entity Upper as select from Orders { key ID, upper(customer) as name : String } group by ID;`, {
      errors: [
        { messageId: 'ungroupedColumn', data: { column: 'customer', entity: 'test.Totals' }, line: 9, column: 39 },
        { messageId: 'ungroupedColumn', data: { column: 'name', entity: 'test.Upper' }, line: 10, column: 46 }
      ]
    }),
    // the key of the source decides only its own columns, not those of a to-many association
    cds(`entity Orders { key ID : UUID; items : Composition of many { key pos : Integer; product : String; }; }
entity V as select from Orders { key ID, items.product, count(*) as items : Integer } group by ID, items.product;
entity W as select from Orders { key ID, key items.pos, items.product, count(*) as items : Integer }
  group by ID, items.pos, items.product;`, {
      errors: [{ messageId: 'nonKeyInGroupBy', data: { column: 'items.product', entity: 'V' }, line: 2 }]
    }),
    // paths with different filters are different columns
    cds(`${books}
entity V as select from Books {
  key ID,
      author[name = 'A'].name as a,
      author[name = 'B'].name as b,
      count(*) as books : Integer
} group by ID, author[name = 'A'].name;`, {
      errors: [{ messageId: 'ungroupedColumn', data: { column: 'author.name', entity: 'V' }, line: 13 }]
    }),
    // two views with the same simple name: the report points at the right one
    cds(`${orders}
context a { entity V as select from Orders as o { key o.OrderNo, sum(o.price) as total } group by o.OrderNo; }
context b { entity V as select from Orders as o { key o.OrderNo, sum(o.price) as total } group by o.OrderNo, o.customer; }`, {
      errors: [{ messageId: 'unselectedInGroupBy', data: { column: 'o.customer', entity: 'test.b.V' }, line: 10 }]
    })
  ]
})
