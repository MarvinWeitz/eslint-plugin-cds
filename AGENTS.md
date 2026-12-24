# Agent instructions

Instructions for AI coding agents (Claude Code, Codex, OpenCode, Copilot and others) working in
this repository. People are welcome to read them too. What the plugin does is in the
[README](README.md).

## What this repository is

`eslint-plugin-cds` (npm package `@cbs-consulting/eslint-plugin-cds`, rule prefix
`@cbs-consulting/cds/`, Node.js 22+, TypeScript compiled to CommonJS in `lib/`) is an ESLint plugin
for the `.cds` files of SAP CAP projects. Its parser parses one file with `@sap/cds-compiler`
without resolving imports and hands the parsed CSN to the rules as parser services.

| Path | What it is |
| --- | --- |
| `src/index.ts` | The plugin: meta, rules, parser and the `recommended` and `all` configs. |
| `src/parsers/cds.ts` | ESLint parser: parses CDS, reports syntax errors, collects comments for `eslint-disable`. |
| `src/compiler.ts` | Loads `@sap/cds-compiler` through the `@sap/cds` of the linted file's project. |
| `src/scanner.ts` | Splits CDS code into comments, strings and words, for what the CSN doesn't have. |
| `src/model.ts` | Finds elements, types and keys in the CSN, following includes, `extend` and views. |
| `src/common.ts` | What `@sap/cds/common` defines, because imports are not resolved. |
| `src/sap-plugin.ts`, `src/directives.ts` | Let the rules of this plugin and of `@sap/eslint-plugin-cds` work with either parser. |
| `src/rules/*.ts` | One file per rule; `utils.ts` has `defineRule` and the shared helpers. |
| `src/types/cds.ts` | The parts of the parsed CSN the rules read. |
| `docs/rules/*.md` | One page per rule, linked from the README and from `meta.docs.url`. |
| `skills/cds-lint/SKILL.md` | Agent skill for users: sets up the plugin and lints `.cds` files; shipped in the package. |
| `plugin.json`, `.claude-plugin/plugin.json` | Agent plugin manifests, so the cbs Agentic Marketplace can list the skill. Their `version` follows `package.json`. |
| `test/` | `node:test` suite on the built `lib/`; rule tests use ESLint's `RuleTester`. |

## Commands

| What | Command |
| --- | --- |
| Install | `npm ci` |
| Whole suite (always run this) | `npm test` (builds first) |
| One file | `npm run build && node --test test/group-by-matches-keys.test.js` |
| Other majors | `npm install --no-save @sap/cds@9 eslint@9 && npm test` |

There is no linter or formatter configured. Match the style of the surrounding code: TypeScript in
`src/` with double quotes and semicolons, JavaScript tests with single quotes and no semicolons.

## Rules

- **Rule names and message ids are public.** Users configure rules by name and may disable them
  by name in `.cds` files. Renaming one is a breaking change; say so in the changelog.
- **A rule only reports what the file shows.** Imports are not resolved, so skip what comes from
  includes or other files instead of guessing.
- **Keep the skill generic.** `skills/cds-lint/SKILL.md` points to the README and `docs/rules`
  instead of listing rules, so a new rule needs no change there.
- **Use the project's `@sap/cds`.** It is a peer dependency; don't add `@sap/cds` or
  `@sap/cds-compiler` as a runtime dependency.
- **Every rule has a test file, a page in `docs/rules` and a row in the README;**
  `test/plugin.test.js` checks this. `test/docs.test.js` lints the examples on the page: a line
  marked ❌ is reported, every other line is not.
- **Test rules with `testRule` from `test/helpers.js`.** It also compiles each snippet with CAP, so
  a test can't use code that CAP rejects. Give a snippet the files it imports with `files`.
- **Rules work without our parser.** Write them with `defineRule`, which parses the file itself
  when another plugin's parser is active.
- **Every pull request adds a line under `## Unreleased` in `CHANGELOG.md`**, written for users,
  or gets the label `no changelog`.
- **CI runs on Windows, macOS and Linux.** Use `path`, don't assume a POSIX shell in tests. Pull
  requests test Windows and Linux only; macOS runs on `main` after the merge and in runs started by
  hand, and a release needs its check "Tested on macOS".
- **Dependencies are pinned exactly** (npm versions without `^`, GitHub Actions by commit SHA).
  Don't add a runtime dependency without asking; the plugin has none.

## Conventions

- **Writing style.** Docs, comments, messages and changelog use short, plain sentences in the
  present tense and say what happens for the user. Rule messages say what is wrong and how to fix
  it. Docstrings are one line where possible.
- **Commits and PRs.** The subject is an imperative sentence in plain words; the body says why,
  and the PR fills in `.github/pull_request_template.md`.

## Don'ts

- Don't skip, disable or loosen a test to make CI pass.
- Don't run the Release workflow, publish to npm or push tags.
- Don't commit `node_modules/`, `lib/`, `*.tgz` or `.env*`.
