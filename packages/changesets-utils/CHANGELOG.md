# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Add `parseChangesetPullRequest` to validate an optional pull request number from changeset frontmatter ([#187](https://github.com/MetaMask/release-tools/pull/187)).
- Add `parseChangesetSummary` for parsing categorized Changeset summaries, and `GrammarError` for structured parse failures ([#41](https://github.com/MetaMask/release-tools/pull/41))
- Add `filterChangesets` for filtering changesets down to selected package releases ([#76](https://github.com/MetaMask/release-tools/pull/76), [#168](https://github.com/MetaMask/release-tools/pull/168))
  - Returns new changeset and release objects, preserves summaries and metadata, drops changesets with no selected releases, and does not mutate its inputs.
  - Keeps the `none` releases of a kept changeset, and keeps changesets with only `none` releases, so that a release consumes them.
- Add `restoreResidualChangesets` for rewriting Changeset files after a partial release ([#78](https://github.com/MetaMask/release-tools/pull/78))
  - Writes back only the releases for packages that were not released, preserves the original summary and bump types, leaves fully consumed Changeset files deleted, and is safe to run more than once.
- Export the supported changeset categories for changelog plugins ([#87](https://github.com/MetaMask/release-tools/pull/87)).

### Changed

- Parse the category with `parseChangesetCategory` and read the entry body with `parseChangesetSummary` ([#186](https://github.com/MetaMask/release-tools/pull/186)).
  - Pass `_.category` to `parseChangesetCategory` and pass the body without a heading or leading bullet to `parseChangesetSummary`.

### Fixed

- Preserve changeset frontmatter metadata when restoring files after a partial release ([#185](https://github.com/MetaMask/release-tools/pull/185)).

[Unreleased]: https://github.com/MetaMask/release-tools/
