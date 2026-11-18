# no-unused-using

Disallows names imported with `using` that the file doesn't use.

Not in `configs.recommended`. Turn it on in your config, or use `configs.all`.

## Why

An unused import doesn't break the build, but it makes the file look as if it depends on models
it doesn't need, and it stays behind after refactoring.

## Examples

Incorrect:

```cds
using { cuid, managed } from '@sap/cds/common'; // ❌ managed is never used

entity Books : cuid {
  title : String(100);
}
```

Correct:

```cds
using { cuid } from '@sap/cds/common';

entity Books : cuid {
  title : String(100);
}
```

## Details

- A name counts as used when the file refers to it, or to something inside it, anywhere: as a
  type, an association target, an include, a view source, in `annotate` or `extend`, or in a path.
  For `using { sap.common }`, `common.Languages` uses it.
- `using from './file';` imports no names and is never reported. Use it for files you need only
  for their extensions and annotations.
- Each unused name is reported on its own, so you can remove it from a list.

## Options

None.
