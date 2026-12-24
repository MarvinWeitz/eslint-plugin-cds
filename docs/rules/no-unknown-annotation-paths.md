# no-unknown-annotation-paths

Disallows paths in annotations that refer to elements the entity doesn't have.

✅ In `configs.recommended`.

## Why

Paths in annotations such as `@UI.LineItem`, `@UI.HeaderInfo` or `@Common.Text` must name an
element of the annotated entity. The CDS compiler accepts any path there and writes it into the
OData metadata as it is. A typo only shows up in the running Fiori app, as an empty column or a
missing field.

## Examples

Incorrect:

```cds
entity Books {
  key ID    : UUID;
      title : String(100);
}

annotate Books with @UI.LineItem: [
  { Value: ID },
  { Value: titel } // ❌ Books has no element titel
];
```

Correct:

```cds
entity Books {
  key ID    : UUID;
      title : String(100);
}

annotate Books with @UI.LineItem: [
  { Value: ID },
  { Value: title }
];
```

## Details

- Checks annotations on entities and their elements, and in `annotate … with` and `extend … with`
  when the entity is defined in the same file.
- Annotations of an aspect are checked with each entity in the file that includes it, because they
  can name any element of that entity. An aspect that no entity in the file includes is skipped.
- For a path such as `author.name`, only the first segment is checked. `$self.title` is checked
  as `title`. Paths that start with `$`, such as `$user`, are skipped.
- References in expressions, such as `@UI.Hidden: (status = 'closed')`, are checked too.
- Strings like `Target: '@UI.FieldGroup#Main'` and `ValueListProperty: 'ID'` are not paths.
  `Action`, `SemanticObject`, `CollectionPath` and `entity` name something other than an element,
  so they are skipped. The same goes for `@Search.ranking: HIGH` and the `_` in
  `@assert.range: [0, _]`.
- Elements that CAP adds are known: draft elements such as `IsActiveEntity`, `texts`,
  `localized` and `up_`.
- Flattened names are known: foreign keys such as `author_ID` and elements of structures such as
  `address_street`. For an element with a type from another file or from `@sap/cds/common`, such as
  `currency : Currency`, every name that starts with `currency_` is accepted.
- Elements of `cuid`, `managed`, `temporal`, `sap.common.CodeList` and `sap.common.TextsAspect`
  are known when the file imports from `@sap/cds/common`.
- Views and projections are checked when their elements follow from the file: from an explicit
  column list, or from `*` and sources defined in the same file.
- An entity whose elements the file doesn't fully show is skipped: an include or a source from
  another file, and columns such as `author.{ name }`. So is an `annotate` whose target is defined
  in another file, which is where Fiori annotations usually live.

## Options

None.
