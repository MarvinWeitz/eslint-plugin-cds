# Copilot instructions

Follow [AGENTS.md](../AGENTS.md) at the repository root. It holds the layout, the test commands
and the rules CI enforces.

The short version:

- Rule names and message ids are public; renaming one is a breaking change.
- Rules only report what the linted file shows; imports are not resolved.
- Every rule has a test file, a page in `docs/rules` and a row in the README.
- Every pull request adds a user-facing line under `## Unreleased` in `CHANGELOG.md`, or gets the label `no changelog`.
- Code runs on Windows, macOS and Linux with Node.js 22 or newer.
- Dependencies and GitHub Actions are pinned exactly.
