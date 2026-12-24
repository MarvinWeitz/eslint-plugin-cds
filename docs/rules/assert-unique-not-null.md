# assert-unique-not-null

Requires every element in an `@assert.unique` constraint to be `not null` or a key.

✅ In `configs.recommended`.

## Why

CAP turns `@assert.unique` into a unique constraint on the database. Databases treat `NULL`
values as distinct from each other, so rows that leave a constrained element empty are never
duplicates. A constraint on a nullable element lets exactly the duplicates through that it was
meant to stop.

## Examples

The books refer to this entity:

```cds
entity Authors { key ID : UUID; }
```

Incorrect:

```cds
@assert.unique.byCode: [code]
entity Codes {
  key ID   : UUID;
      code : String(20); // ❌ can be null
}

@assert.unique.byAuthor: [author]
entity Books {
  key ID     : UUID;
      author : Association to Authors; // ❌ the foreign key author_ID can be null
}
```

Correct:

```cds
@assert.unique.byCode: [code]
entity Codes {
  key ID   : UUID;
      code : String(20) not null;
}

@assert.unique.byAuthor: [author]
entity Books {
  key ID     : UUID;
      author : Association to Authors not null;
}
```

## Details

- Both `@assert.unique` and named constraints such as `@assert.unique.byCode` are checked, also
  when `annotate … with` or `extend … with` in the same file adds them, or when an entity gets
  them from an aspect in the same file.
- Name the association itself, like `[author]`. CAP turns it into the foreign key columns, and
  rejects a path such as `[author.ID]` when it builds the SQL.
- `not null` can come from the type of the element, such as `type Code : String(20) not null`.
  When the type is in another file, the element is skipped.
- A structured element is as many columns as it has elements, and `not null` on the structure
  doesn't apply to them. So each of its elements in the constraint must be `not null`.
- Elements the file does not declare, for example from `cuid`, `managed` or another file, are
  skipped. So are views and projections, because CAP creates no constraint for them.

## Options

None.
