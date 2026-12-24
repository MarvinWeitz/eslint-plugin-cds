---
name: cds-lint
description: Sets up and runs @cbs-consulting/eslint-plugin-cds, the ESLint rules for SAP CAP CDS models. Use when creating or editing .cds files, working in an SAP CAP project (a package.json with @sap/cds), adding or fixing linting for CDS, or when ESLint reports a @cbs-consulting/cds/ rule.
license: Apache-2.0
---

# Lint CDS models with eslint-plugin-cds

`@cbs-consulting/eslint-plugin-cds` adds ESLint rules for the `.cds` files of SAP CAP projects. It
catches modeling mistakes the CDS compiler accepts but that break at runtime or let bad data in.
Rules are named `@cbs-consulting/cds/<rule>`.

Use this skill in two situations:

1. **Setup.** The project is a CAP project and the plugin is not set up yet, or the user asks for
   CDS linting.
2. **Editing.** You create or change `.cds` files in a project that has the plugin. Lint what you
   changed before you say the work is done.

## Is this a CAP project?

It is one when `package.json` lists `@sap/cds` in `dependencies` or `devDependencies` and there are
`.cds` files, usually in `db/`, `srv/` and `app/`. In a monorepo, work in the package that holds the
`.cds` files.

## Setup

Check first, then change only what is missing. Tell the user what you changed.

1. **Requirements.** Node.js 22 or newer, `@sap/cds` 8 or newer in the project, and ESLint 9 or
   newer with flat config (`eslint.config.js`, `.mjs`, `.cjs` or `.ts`). If the project still uses
   `.eslintrc*`, stop and ask the user before migrating it to flat config.
2. **Already set up?** Look for `@cbs-consulting/eslint-plugin-cds` in `package.json` and for
   `configs.recommended` or `@cbs-consulting/cds/` in the ESLint config. If both are there, skip
   to [Verify](#verify).
3. **Install** as dev dependencies, with the project's package manager (look for its lock file):

   ```bash
   npm install --save-dev @cbs-consulting/eslint-plugin-cds eslint
   ```

   Leave out `eslint` if it is installed already. Don't add `@sap/cds`: the plugin uses the one the
   project has.
4. **Configure.** Add the recommended config to the existing flat config, next to the configs that
   are there. Create `eslint.config.js` only if there is none. In CommonJS:

   ```js
   const cds = require('@cbs-consulting/eslint-plugin-cds')

   module.exports = [
     cds.configs.recommended
     // the project's other configs
   ]
   ```

   In an ES module (`eslint.config.mjs`, or `"type": "module"` in `package.json`):

   ```js
   import cds from '@cbs-consulting/eslint-plugin-cds'

   export default [
     cds.configs.recommended
     // the project's other configs
   ]
   ```

   `configs.recommended` sets the CDS parser for `**/*.cds` and turns on the recommended rules.
   `configs.all` turns on every rule; use it only if the user asks.

   If the project already uses SAP's `@sap/eslint-plugin-cds`, keep it and put its configs after
   `cds.configs.recommended`. If another config without `files` makes rules fail on `.cds` files,
   such as the type-checked rules of `typescript-eslint`, limit that config to its own files.
5. **Script.** If `package.json` has no `lint` script, add `"lint": "eslint ."`.
6. **VS Code.** If the project has a `.vscode/` folder or the user works in VS Code, add `"cds"` to
   `eslint.validate` in `.vscode/settings.json`. Merge it into the existing list and keep the
   other entries:

   ```json
   {
     "eslint.validate": ["javascript", "typescript", "cds"]
   }
   ```

   The user needs the ESLint extension (`dbaeumer.vscode-eslint`).

## Verify

Run ESLint on the CDS folders and show the user the result:

```bash
npx eslint db/ srv/ app/
```

Pass only folders that exist. A config error means the setup is wrong; fix it before you go on.
Findings in existing files are not setup errors: report them and ask before fixing them, because
fixing them changes the data model.

## When you edit `.cds` files

After you create or change `.cds` files, lint the files you touched:

```bash
npx eslint path/to/changed.cds
```

- **Fix the model, not the rule.** Each message says what is wrong and how to fix it. Change the
  CDS so the finding goes away.
- **Read the rule's page** when a message is not enough. It is in the installed package at
  `node_modules/@cbs-consulting/eslint-plugin-cds/docs/rules/<rule>.md`, with examples of wrong
  and right code. The README lists all rules.
- **Disable only with the user's consent.** If a finding is intended, ask the user, then silence
  only that line and name the rule:

  ```cds
  code : String(20); // eslint-disable-line @cbs-consulting/cds/assert-unique-not-null
  ```

- **A parsing error comes from the CDS compiler,** at the line and column given: wrong syntax, but
  also a name that is defined twice or not at all. Fix it first and lint again. Only the first error
  is shown, and rules don't run on a file that has one.
- **Don't change the ESLint config to get a clean run** unless the user asks.

## Limits

The plugin reads one file at a time and does not resolve `using` imports. Aspects, types and
entities from other files and `annotate` statements in other files are
not checked. A clean lint run does not mean the whole model compiles. To check that, compile the
model too, in the folder of the CAP project:

```bash
node -e "require('@sap/cds').load('*').then(() => console.log('The model compiles'))"
```
