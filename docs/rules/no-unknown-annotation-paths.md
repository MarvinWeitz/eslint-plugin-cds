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
annotate Books with @UI.LineItem: [
  { Value: ID },
  { Value: title }
];
```

## Details

- Checks annotations on entities and aspects, on their elements, and in `annotate … with` when
  the annotated entity is defined in the same file.
- For a path such as `author.name`, only the first segment is checked. `$self.title` is checked
  as `title`. Paths that start with `$`, such as `$user`, are skipped.
- References in expressions, such as `@UI.Hidden: (status = 'closed')`, are checked too.
- Strings like `Target: '@UI.FieldGroup#Main'` and `ValueListProperty: 'ID'` are not paths.
  `Action`, `SemanticObject`, `CollectionPath` and `entity` name something other than an element,
  so they are skipped.
- Elements that CAP adds are known: draft elements such as `IsActiveEntity`, `texts`,
  `localized`, `up_`, and foreign keys of managed associations such as `author_ID`.
- Elements of `cuid`, `managed`, `temporal`, `sap.common.CodeList` and `sap.common.TextsAspect`
  are known when the file imports from `@sap/cds/common`.
- Views and projections are checked when their elements follow from the file: from an explicit
  column list, or from `*` and a source defined in the same file.
- An entity whose elements the file doesn't fully show is skipped: an include from another file,
  a source from another file, joins, unions and `inline` columns. So is an `annotate` whose target
  is defined in another file, which is where Fiori annotations usually live.

## Options

None.
