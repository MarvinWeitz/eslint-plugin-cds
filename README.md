<div align="center">

<img src=".github/assets/logo.svg" alt="" width="120" />

# cbs ESLint Plugin for CDS

**Catch CDS modeling mistakes in the editor, before the database or a duplicate row does.**

[![npm](https://img.shields.io/npm/v/@cbs-consulting/eslint-plugin-cds?logo=npm&logoColor=white)](https://www.npmjs.com/package/@cbs-consulting/eslint-plugin-cds)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white)](package.json)
[![SAP CAP](https://img.shields.io/badge/%40sap%2Fcds-8%20%7C%209%20%7C%2010-0F4C5C)](#-how-it-works-and-its-limits)
[![ESLint](https://img.shields.io/badge/eslint-9%20%7C%2010-0F4C5C?logo=eslint&logoColor=white)](#-quick-start)

</div>

---

`@cbs-consulting/eslint-plugin-cds` adds ESLint rules for the `.cds` files of SAP CAP projects.
The rules check things the CDS compiler accepts but that break at runtime or let bad data in: a
view whose key doesn't match its `GROUP BY`, or an `@assert.unique` constraint on an element that
can be null. Problems show up in VS Code as you type and fail the pipeline like any other lint
error.

It complements SAP's own [`@sap/eslint-plugin-cds`](https://www.npmjs.com/package/@sap/eslint-plugin-cds)
and can run next to it.

```text
$ npx eslint db/
db/views.cds
  12:7  error  Key 'o.OrderNo' of 'my.app.OrderTotals' is not in GROUP BY, so the key is not unique. Add it to GROUP BY  @cbs-consulting/cds/group-by-matches-keys

db/schema.cds
  18:7  error  Element 'code' is used in @assert.unique.byCode of 'my.app.Codes' but can be null. Declare it 'not null' or remove it from the constraint  @cbs-consulting/cds/assert-unique-not-null
```

## ✨ Rules

| Rule | What it checks | Recommended |
| --- | --- | --- |
| [`group-by-matches-keys`](docs/rules/group-by-matches-keys.md) | The keys of a view with `GROUP BY` are exactly the grouped columns. | ✅ |
| [`assert-unique-not-null`](docs/rules/assert-unique-not-null.md) | Every element in an `@assert.unique` constraint is `not null` or a key. | ✅ |
| [`no-unknown-annotation-paths`](docs/rules/no-unknown-annotation-paths.md) | Paths in annotations such as `@UI.LineItem` name elements the entity has. | ✅ |
| [`require-string-length`](docs/rules/require-string-length.md) | `String` elements and types have a length, so every database gets the same column. | |
| [`no-unused-using`](docs/rules/no-unused-using.md) | Every name imported with `using` is used. | |

## 🚀 Quick start

```bash
npm install --save-dev @cbs-consulting/eslint-plugin-cds eslint # your project already has @sap/cds
```

`eslint.config.js`:

```js
const cds = require('@cbs-consulting/eslint-plugin-cds')

module.exports = [
  cds.configs.recommended
  // your other configs
]
```

The config sets the CDS parser for `**/*.cds` and turns on the recommended rules. Then run
`npx eslint .`.

## 📝 Configuration

To pick rules or change their level, configure the plugin yourself:

```js
const cds = require('@cbs-consulting/eslint-plugin-cds')

module.exports = [
  {
    files: ['**/*.cds'],
    languageOptions: { parser: cds.parsers.cds },
    plugins: { '@cbs-consulting/cds': cds },
    rules: {
      '@cbs-consulting/cds/group-by-matches-keys': 'error',
      '@cbs-consulting/cds/assert-unique-not-null': 'warn'
    }
  }
]
```

| Config | What it turns on |
| --- | --- |
| `configs.recommended` | The rules marked recommended above, as errors. |
| `configs.all` | Every rule, as errors. New rules join it in minor releases. |

To silence one finding, use an ESLint comment in the `.cds` file:

```cds
entity Codes {
  key ID   : UUID;
      code : String(20); // eslint-disable-line @cbs-consulting/cds/assert-unique-not-null
}
```

### VS Code

Install the [ESLint extension](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint)
and let it check CDS files, in `.vscode/settings.json`:

```json
{
  "eslint.validate": ["javascript", "typescript", "cds"]
}
```

## 🤖 AI coding agents

The package comes with an [agent skill](skills/cds-lint/SKILL.md). It tells coding agents how to
set up the plugin in a CAP project and to lint the `.cds` files they change, and it loads by
itself when an agent works on CDS models.

The repository is also a plugin in the
[cbs Agentic Marketplace](https://github.com/cbs-consulting/agentic-marketplace), so you can
install the skill once for all your projects:

```text
/plugin marketplace add cbs-consulting/agentic-marketplace     # Claude Code
/plugin install eslint-plugin-cds@cbs-consulting
```

```bash
copilot plugin marketplace add cbs-consulting/agentic-marketplace  # GitHub Copilot CLI
copilot plugin install eslint-plugin-cds@cbs-consulting
codex plugin marketplace add cbs-consulting/agentic-marketplace    # Codex, then /plugins
```

For other agents, or to keep the skill in your repository, copy it from the installed package into
your agent's skills folder, for example `.claude/skills/` for Claude Code:

```bash
cp -r node_modules/@cbs-consulting/eslint-plugin-cds/skills/cds-lint .claude/skills/
```

## ❓ How it works and its limits

- **One file at a time.** The parser reads each `.cds` file with the `@sap/cds-compiler` that
  your project's `@sap/cds` brings, without resolving `using` imports. That keeps linting fast
  and lets every file lint on its own, even with errors elsewhere in the model.
- **What is not in the file is not checked.** Elements that come from an include such as
  `cuid` or `managed`, an entity defined in another file, or an `annotate` in another file are
  skipped instead of guessed.
- **Syntax errors are reported once,** as an ESLint parsing error at the position the compiler
  gives.
- **Needs `@sap/cds` 8 or newer** in the project, and ESLint 9 or newer with flat config.

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security problems go through the
[Security Policy](SECURITY.md), not public issues.

## 📄 License

[Apache License 2.0](LICENSE), © 2026 cbs Corporate Business Solutions Unternehmensberatung GmbH.
