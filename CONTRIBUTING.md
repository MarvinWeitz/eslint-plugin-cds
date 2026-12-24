# Contributing

Thank you for helping to improve eslint-plugin-cds. This guide explains how to propose a change.
The rules that tests and CI enforce are collected in [AGENTS.md](AGENTS.md); they apply to people
and coding agents alike.

By taking part in this project you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). To
report a security problem, follow the [Security Policy](SECURITY.md) instead of opening an issue.

## Reporting bugs and requesting features

Search the [existing issues](https://github.com/cbs-consulting/eslint-plugin-cds/issues) first. If
nothing matches, open a new issue with the bug report or feature request form. For a new rule,
open an issue before you start so we can agree on what it checks and whether it belongs in
`recommended`.

Remove customer names and internal details from CDS snippets before you paste them.

## Making a change

1. Fork the repository and create a branch from `main`.
2. Install the dependencies (Node.js 22 or newer):

   ```bash
   npm ci
   ```

3. Make your change and add or update the tests for it. Rule tests use ESLint's `RuleTester`
   with CDS snippets inline, in `test/<rule>.test.js`. Each snippet has to compile with CAP.
4. Check that everything passes:

   ```bash
   npm test
   ```

   CI runs the suite on Windows and Linux against `@sap/cds` 8, 9 and 10 and ESLint 9 and 10.
   macOS runs only after the merge, on `main`, and when CI is started by hand, because GitHub
   often has no free macOS machine. To try another major locally:
   `npm install --no-save @sap/cds@9 eslint@9 && npm test`.

5. Update the README and the rule's page in `docs/rules` when the behavior changes. A new rule
   gets its own page, a row in the README's rule table and a test file.
6. Add a line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md) that describes the change for
   users. A pull request that changes nothing a user notices, such as a CI, test or
   documentation fix, gets the label "no changelog" instead.
7. Open a pull request against `main` and fill in the template. It needs the checks
   **Test features** and **Changelog entry**. A macOS failure shows up on `main` after the merge;
   fix it in a new pull request.

Do not change the version: it is raised only when a release is prepared.

## Preparing a release

1. Raise the version in `package.json` with `npm version <version> --no-git-tag-version`, and in
   `plugin.json` and `.claude-plugin/plugin.json`; `npm test` checks that they match. Update the
   table in `SECURITY.md` for a new minor version.
2. In `CHANGELOG.md`, rename "Unreleased" to `<version> - <date>`. If users have to do something,
   start with an upgrade note.
3. After the merge, wait for the check **Tested on macOS** on the merged commit. The workflow
   **Retry unstarted jobs** runs macOS jobs again that got no machine, right after CI and then
   hourly, up to 30 attempts. If it still hasn't passed, re-run the failed jobs of CI or start CI
   by hand on `main`. Dependabot updates that merge by themselves start no CI on `main`, so start
   it by hand when one of them is the newest commit.
4. Then a maintainer starts the **Release** workflow. It refuses a commit without a passed
   **Tested on macOS** check. The maintainer approves the staged version on npmjs.com. The workflow
   then creates the GitHub release. If the approval takes longer than half an hour, choose "Re-run
   failed jobs" in the workflow run afterwards.

## Commit messages

Write the subject as an imperative sentence in plain words, for example "Check UNION branches in
group-by-matches-keys", and say in the body why the change is needed. Keep each pull request to
one topic.

## License

By contributing you agree that your contribution is licensed under the
[Apache License 2.0](LICENSE), the license of this project.
