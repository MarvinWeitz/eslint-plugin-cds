# group-by-matches-keys

Requires the key of a CDS view with `GROUP BY` to match the grouped columns.

✅ In `configs.recommended`.

## Why

A view's key promises one row per key value. With `GROUP BY`, the database returns one row per
group. The two only agree when the key identifies a group:

- A key that is not grouped is aggregated away, or the database rejects the view.
- A grouped column that is not part of the key splits a key value over several rows, unless the
  key decides its value. Then the key is not unique, and OData reads by key and draft handling
  return the wrong row or fail.
- A selected column that is neither aggregated nor grouped is invalid SQL, which you'd otherwise
  only see when you deploy to SAP HANA or PostgreSQL.

## Examples

The views read this entity:

```cds
entity Items {
  key order    : UUID;
  key pos      : Integer;
      customer : String(100);
      product  : String(100);
      price    : Decimal(10, 2);
}
```

Incorrect:

```cds
entity OrderTotals as select from Items {
  key order,
  key pos,                    // ❌ key, but not in GROUP BY
      customer,               // ❌ neither aggregated nor in GROUP BY
      sum(price) as total
} group by order;

entity CustomerTotals as select from Items {
  key customer,
      sum(price) as total
} group by customer, product; // ❌ grouped, but not part of the key
```

Correct:

```cds
entity OrderTotals as select from Items {
  key order,
      max(customer) as customer : String(100),
      sum(price)    as total
} group by order;

entity CustomerTotals as select from Items {
  key customer,
  key product,
      sum(price) as total
} group by customer, product;

entity ItemTotals as select from Items {
  key order,
  key pos,
      product, // the key of Items is in the key, so there is one product for each row
      sum(price) as total
} group by order, pos, product;
```

## Details

- Views with `select from` and with `projection on` are checked.
- **More grouped columns than keys.** This is fine when the key contains the key of the source, or
  an association and the column comes from its target, like `customer.name` with the key
  `customer`. Through a to-many association there can still be several rows, so such a column has
  to be in the key.
- **No explicit key.** A view without `key` takes the key of its source, so only its ungrouped
  columns are reported.
- **Sources in other files.** When the file doesn't show the key of the source, or when the view
  joins several sources, grouped columns that are not in the key are not reported.
- `ID`, `o.ID` and `Orders.ID` are the same column. So are an association and its foreign key, such
  as `author` and `author.ID`, and a structure and its elements.
- Each branch of a `UNION` is checked, but only the first one for its key, because it decides the
  key of the view.
- Views that select `*` are skipped: their columns come from the source entity.
- Constants, view parameters such as `:year` and variables such as `$now` and `$user.id` don't
  need to be grouped. Neither do subqueries and associations with an `on` condition.
- An expression is reported when it uses a column that is not grouped. If it calls a function the
  rule doesn't know, it is not reported, because the function can be an aggregate.

## Options

None.
