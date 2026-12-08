# `@metamask/changesets-changelog`

Changesets changelog module for MetaMask

## Installation

`yarn add @metamask/changesets-changelog`

or

`npm install @metamask/changesets-changelog`

## Changeset format

Set the changelog category under `_.category` in the YAML frontmatter. Write one entry in the body without a heading or leading bullet. See [Changesets mode](https://github.com/MetaMask/release-tools/blob/main/packages/create-release-branch/docs/setup.md#changesets-mode) for an example and the list of categories.

Set `_.pullRequest` to an unquoted positive integer to link to a specific pull request in the configured repository. If you omit it, the plugin looks for the number in the changeset commit subject.

## Contributing

This package is part of a monorepo. Instructions for contributing can be found in the [monorepo README](https://github.com/MetaMask/release-tools#readme).
