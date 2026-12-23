# Changelog

What changed in each release of eslint-plugin-cds, newest first. Add your change under
"Unreleased" in the same pull request. To release, raise the version and rename "Unreleased" to
that version and the date.

## Unreleased

- An agent skill sets up the plugin in CAP projects and has coding agents lint the `.cds` files
  they change. Install it from the cbs Agentic Marketplace with
  `/plugin install eslint-plugin-cds@cbs-consulting` in Claude Code, or in GitHub Copilot CLI and
  Codex, or copy `skills/cds-lint` from the package. The package now also contains the rule pages
  from `docs/rules`.
- The package is now `@cbs-consulting/eslint-plugin-cds`, following ESLint's naming, and rules are
  named `@cbs-consulting/cds/<rule>`. It replaces `@cbs-consulting/cds-eslint` 1.0.0; change the
  package and the rule prefix in your ESLint config.
- Files that import from other files or from `@sap/cds/common` no longer fail with a parsing error.
  Imports are not resolved, so each file lints on its own.
- `@sap/cds` is now a peer dependency, and the parser uses the CDS compiler of your project.
  Supported are `@sap/cds` 8, 9 and 10, ESLint 9 and 10, and Node.js 22 or newer.
- A CDS syntax error is reported once, as a parsing error at the right line and column, instead
  of once per rule at the start of the file.
- Reports point at the right line when two views or entities share a name in different contexts
  or services, and no longer mark one character too many.
- `eslint-disable` comments now work in `.cds` files.
- New rule `no-unknown-annotation-paths`, in the recommended config: reports annotation paths such
  as `@UI.LineItem: [{ Value: titel }]` that name an element the entity doesn't have.
- New rule `require-string-length`: reports `String` without a length, which gets a different
  column length on SAP HANA, SQLite and PostgreSQL.
- New rule `no-unused-using`: reports names imported with `using` that the file doesn't use.
- `group-by-matches-keys` treats `ID`, `o.ID` and `Orders.ID` as the same column, checks each
  branch of a `UNION`, skips views that select `*`, and reports selected columns that are neither a
  key, aggregated nor grouped. Its messages say how to fix the problem.
- `assert-unique-not-null` checks the association in a path such as `author.ID`, not the target's
  key, and also checks `annotate … with @assert.unique` in the same file.
- Each rule has its own page in `docs/rules`.
- The unused `.cds` processor is removed.

## 1.0.0 - 2026-02-08

- First version, published as `@cbs-consulting/cds-eslint`, with the rules
  `group-by-matches-keys` and `assert-unique-not-null`.
