# assert-unique-not-null

Requires every element in an `@assert.unique` constraint to be `not null` or a key.

✅ In `configs.recommended`.

## Why

CAP turns `@assert.unique` into a unique constraint on the database. Databases treat `NULL`
values as distinct from each other, so rows that leave a constrained element empty are never
duplicates. A constraint on a nullable element lets exactly the duplicates through that it was
meant to stop.

## Examples

Incorrect:

```cds
@assert.unique.byCode: [code]
entity Codes {
  key ID   : UUID;
      code : String(20); // ❌ can be null
}

@assert.unique.byAuthor: [author.ID]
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

@assert.unique.byAuthor: [author.ID]
entity Books {
  key ID     : UUID;
      author : Association to Authors not null;
}
```

## Details

- Both `@assert.unique` and named constraints such as `@assert.unique.byCode` are checked, also
  when they are added with `annotate … with` in the same file.
- For a path such as `author.ID`, the first segment is the element that is checked, because the
  foreign key column is as nullable as the association.
- Elements the file does not declare, for example from `cuid`, `managed` or another file, are
  skipped.

## Options

None.
