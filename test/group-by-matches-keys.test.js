'use strict'
const { plugin, ruleTester, cds } = require('./helpers')

const orders = `namespace test;
entity Orders {
  key ID       : UUID;
  key OrderNo  : String(10);
      customer : String;
      price    : Decimal(10, 2);
}
`

ruleTester().run('group-by-matches-keys', plugin.rules['group-by-matches-keys'], {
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
      count(*) as orders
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
  key o.ID,
      o.customer,
      sum(o.price) as total
} group by o.ID,
           o.customer;`, {
      errors: [{ messageId: 'nonKeyInGroupBy', line: 14, column: 12, endColumn: 22 }]
    }),
    cds(`${orders}
entity Totals as select from Orders as o {
  key o.ID,
      count(*) as orders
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
      errors: [{ messageId: 'missingKeyInGroupBy', data: { column: 'p.OrderNo', entity: 'test.Both' } }]
    }),
    // two views with the same simple name: the report points at the right one
    cds(`${orders}
context a { entity V as select from Orders as o { key o.ID, sum(o.price) as total } group by o.ID; }
context b { entity V as select from Orders as o { key o.ID, sum(o.price) as total } group by o.ID, o.customer; }`, {
      errors: [{ messageId: 'unselectedInGroupBy', data: { column: 'o.customer', entity: 'test.b.V' }, line: 10 }]
    })
  ]
})
