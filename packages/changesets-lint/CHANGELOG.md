# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Check that `_.pullRequest`, when present, is an unquoted positive integer ([#187](https://github.com/MetaMask/release-tools/pull/187)).
- Add `check-packages` subcommand and `checkChangedPackages` API to verify changed workspace packages have matching Changesets ([#177](https://github.com/MetaMask/release-tools/pull/177))
- Add the `changesets-lint` CLI with progress and colored status output to validate all Changeset files using Yarn workspace package names ([#131](https://github.com/MetaMask/release-tools/pull/131))
- Add Changeset file validation against MetaMask conventions ([#93](https://github.com/MetaMask/release-tools/pull/93))
- Add `lintChangesets` to validate all Changeset files in a repository ([#101](https://github.com/MetaMask/release-tools/pull/101))

### Changed

- Require `_.category` in changeset frontmatter and reject a category heading or leading bullet in the summary ([#186](https://github.com/MetaMask/release-tools/pull/186)).
  - Move the old `## <category>` heading into `_.category` and remove the leading bullet from the entry.
- Treat the `_` frontmatter key as Changesets metadata when checking package bumps ([#185](https://github.com/MetaMask/release-tools/pull/185)).

[Unreleased]: https://github.com/MetaMask/release-tools/
