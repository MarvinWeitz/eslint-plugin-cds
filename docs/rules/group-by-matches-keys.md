# group-by-matches-keys

Requires the keys of a CDS view with `GROUP BY` to be exactly the grouped columns.

✅ In `configs.recommended`.

## Why

A view's key promises one row per key value. With `GROUP BY`, the database returns one row per
group. The two only agree when the key columns and the `GROUP BY` columns are the same:

- A key that is not grouped is aggregated away, or the database rejects the view.
- A grouped column that is not a key splits a key value over several rows, so the key is not
  unique. OData reads by key and draft handling then return the wrong row or fail.
- A selected column that is neither a key, aggregated nor grouped is invalid SQL, which you'd
  otherwise only see at deploy time.

## Examples

Incorrect:

```cds
entity OrderTotals as select from Orders as o {
  key o.ID,
  key o.OrderNo,          // ❌ key, but not in GROUP BY
      o.customer,         // ❌ neither key, aggregated nor grouped
      sum(o.price) as total
} group by o.ID;

entity CustomerTotals as select from Orders as o {
  key o.ID,
      sum(o.price) as total
} group by o.ID, o.customer; // ❌ grouped, but not selected as key
```

Correct:

```cds
entity OrderTotals as select from Orders as o {
  key o.ID,
  key o.OrderNo,
      sum(o.price) as total
} group by o.ID, o.OrderNo;

entity CustomerTotals as select from Orders as o {
  key o.customer,
      sum(o.price) as total
} group by o.customer;
```

## Details

- `ID`, `o.ID` and `Orders.ID` count as the same column when the view selects from one source.
  With joins, columns are compared as written.
- Each branch of a `UNION` is checked on its own.
- Views that select `*` are skipped: their keys come from the source entity.
- Columns that are expressions or function calls, other than the aggregates `avg`, `count`,
  `max`, `min`, `sum`, `string_agg`, `stddev`, `var`, `variance` and `median`, are not compared.

## Options

None.
