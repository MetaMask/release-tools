# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Use the optional `_.pullRequest` frontmatter field to link a changelog entry to the original pull request when another pull request adds the changeset ([#187](https://github.com/MetaMask/release-tools/pull/187)).
- Add local pull request resolution from Git commit subjects ([#84](https://github.com/MetaMask/release-tools/pull/84))
- Add Keep a Changelog categories and repository option validation ([#87](https://github.com/MetaMask/release-tools/pull/87))
- Generate categorized changelog entries ([#88](https://github.com/MetaMask/release-tools/pull/88))
- Generate Keep a Changelog version headings ([#90](https://github.com/MetaMask/release-tools/pull/90))
- Write a changelog entry without a pull request link if the commit subject of its changeset has no pull request number ([#169](https://github.com/MetaMask/release-tools/pull/169))
- Accept an optional `cwd` option so commit lookup works outside the repository root ([#169](https://github.com/MetaMask/release-tools/pull/169))

### Changed

- Read the changelog category from `_.category` in changeset frontmatter and render the body as a single entry ([#186](https://github.com/MetaMask/release-tools/pull/186)).
  - Move the old `## <category>` heading into `_.category` and remove the leading bullet from the entry.
- Update the Changesets type dependency to support metadata in changelog inputs ([#185](https://github.com/MetaMask/release-tools/pull/185)).

[Unreleased]: https://github.com/MetaMask/release-tools/
