# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Add `--allowMissingUnreleasedSection` and `--removeEmptyUnreleasedSection` options to the `validate` command for changelogs managed with Changesets ([#134](https://github.com/MetaMask/release-tools/pull/134))
  - With `--allowMissingUnreleasedSection`, the `Unreleased` section is optional.
  - With `--removeEmptyUnreleasedSection`, `--fix` removes an empty `Unreleased` section. This requires `--allowMissingUnreleasedSection`.
- Add `allowMissingUnreleasedSection` and `removeEmptyUnreleasedSection` options to `parseChangelog` and `validateChangelog`, and a `removeEmptyUnreleasedSection` option to the `Changelog` constructor, so changelogs managed with Changesets no longer need an `Unreleased` section ([#134](https://github.com/MetaMask/release-tools/pull/134))

### Fixed

- Use the trailing PR number when matching squash commits for `--preventBackfill` so a revert does not restore older changes or hide newer ones ([#189](https://github.com/MetaMask/release-tools/pull/189))

## [7.1.0]

### Added

- Add `--all` flag to the `validate` and `update` commands to run on the changelog of every workspace package in the Yarn project ([#132](https://github.com/MetaMask/release-tools/pull/132))
  - Packages without a changelog are skipped.
  - The tag prefix defaults to `<package name>@` for each package.
  - The flag cannot be combined with `--root`, `--currentVersion`, `--versionBeforePackageRename`, or `--tagPrefixBeforePackageRename`.

## [7.0.1]

### Fixed

- Improve populating changelogs from commits/PRs to prepare for AI-powered release workflows in MetaMask clients ([#127](https://github.com/MetaMask/release-tools/pull/127), [#130](https://github.com/MetaMask/release-tools/pull/130))
  - Handle extracting the PR number from a Runway-generated cherry-pick commit subject even when the subject has been hard-wrapped
  - Repair a Markdown link that accidentally splits a word
  - Handle parsing the PR number from a malformed link
  - Don't skip a PR that has a non-empty `CHANGELOG entry:` line even when it also has a `no-changelog` label
  - Use the trailing squash-merge PR reference when a commit subject includes both an original PR and its own PR
  - Parse a combined short PR reference such as `(#79, #91)` in an existing changelog entry as separate PRs (previously no PR numbers were extracted, so PRs documented this way were regenerated as duplicate entries in later releases)

## [7.0.0]

### Changed

- **BREAKING:** Drop CommonJS support ([#100](https://github.com/MetaMask/release-tools/pull/100))
  - This package is now ESM-only, but can still be used in CommonJS projects via `require(esm)` in modern Node.js versions (22+), or dynamic imports in older Node.js versions.
- This package was migrated from [`MetaMask/auto-changelog`](https://github.com/MetaMask/auto-changelog). See [the original changelog](https://github.com/MetaMask/auto-changelog/blob/v6.2.1/CHANGELOG.md) for changes prior to the migration.

[Unreleased]: https://github.com/MetaMask/release-tools/compare/@metamask/auto-changelog@7.1.0...HEAD
[7.1.0]: https://github.com/MetaMask/release-tools/compare/@metamask/auto-changelog@7.0.1...@metamask/auto-changelog@7.1.0
[7.0.1]: https://github.com/MetaMask/release-tools/compare/@metamask/auto-changelog@7.0.0...@metamask/auto-changelog@7.0.1
[7.0.0]: https://github.com/MetaMask/release-tools/releases/tag/@metamask/auto-changelog@7.0.0
