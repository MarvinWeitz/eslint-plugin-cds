# Security Policy

## Supported Versions

Only the latest release of eslint-plugin-cds (the npm package `@cbs-consulting/eslint-plugin-cds`)
receives security fixes. Upgrade to it before you report a problem.

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |
| < 0.1, and `@cbs-consulting/cds-eslint` | No |

## Reporting a Vulnerability

Do not open a public issue for a security problem. Report it privately in one of these ways:

- Through [GitHub private vulnerability reporting](https://github.com/cbs-consulting/eslint-plugin-cds/security/advisories/new).
- By email to [cp_opensource@cbs-consulting.de](mailto:cp_opensource@cbs-consulting.de),
  with [administrator@cbs-consulting.de](mailto:administrator@cbs-consulting.de) in copy.

Describe the problem, the affected version and the steps to reproduce it. If you know of a fix or
a workaround, add it as well.

We confirm that we received your report within five working days and keep you informed while we
work on a fix. Once the fix is released we publish a security advisory and credit you, unless you
would rather stay anonymous.

## Scope

This policy covers the ESLint plugin: its parser, rules and configs. Examples of what is in scope:

- A `.cds` file that makes the plugin run code, read or write files, or reach the network while
  it is linted.
- A `.cds` file that makes linting hang or use unbounded memory.

Wrong or missing findings are bugs, not security problems; report them as issues. Problems in
`@sap/cds` or `@sap/cds-compiler` belong with SAP.
