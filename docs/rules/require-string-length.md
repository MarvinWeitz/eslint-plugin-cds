# require-string-length

Requires a length for `String` elements and types.

Not in `configs.recommended`. Turn it on in your config, or use `configs.all`.

## Why

A `String` without a length gets a different column on each database:

| Database | Column |
| --- | --- |
| SAP HANA | `NVARCHAR(5000)` |
| SQLite | `NVARCHAR(255)` |
| PostgreSQL | `VARCHAR(255)` |

SQLite doesn't enforce the length, and the CAP runtime only checks lengths that the model
declares. So a long value passes local tests on SQLite and fails in production, on PostgreSQL
above 255 characters and on SAP HANA above 5000. Without a length, the OData metadata has no
`MaxLength` either, so Fiori input fields don't limit what users type.

## Examples

Incorrect:

```cds
entity Books {
  key ID    : UUID;
      title : String;         // ❌
}

type Name : String;           // ❌
```

Correct:

```cds
entity Books {
  key ID    : UUID;
      title : String(100);
      tags  : many String;    // arrays are stored in one large column
      notes : LargeString;
}

type Name : String(100);
```

## Details

- Checks elements of entities and aspects, `type` definitions, structured elements, inline
  `Composition of many { … }` and `extend … with { … }`.
- An element typed with a String type, such as `name : Name`, is checked on the type.
- What has no column of its own is not checked: views, projections, action and function
  parameters, events, `virtual` elements, calculated elements without `stored`, and arrays such as
  `many String`. Neither are entities with `@cds.persistence.skip` or `@cds.persistence.exists`
  set to true.
- If your project sets `cds.cdsc.defaultStringLength`, every database uses the same default and
  you may not need this rule.

## Options

None.
