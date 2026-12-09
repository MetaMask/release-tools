import type {
  ModCompWithPackage,
  NewChangesetWithCommit,
} from '@changesets/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  categorizeDependencyReleaseLine,
  categorizeReleaseLine,
  getDependencyReleaseLine,
  getReleaseLine,
  getVersionHeader,
} from './changelog-functions.js';
import { getPullRequestLink } from './resolve-pull-request.js';

vi.mock('./resolve-pull-request.js', () => ({
  getPullRequestLink: vi.fn(),
}));

const mockedGetPullRequestLink = vi.mocked(getPullRequestLink);

const changeset: NewChangesetWithCommit = {
  id: 'quick-lions-devour',
  metadata: { category: 'added' },
  summary: 'Add a feature\n  - Preserve this detail',
  releases: [{ name: 'pkg-a', type: 'minor' }],
  commit: 'abc1234',
};

const options = { repository: 'MetaMask/core' };

describe('getReleaseLine', () => {
  beforeEach(() => {
    mockedGetPullRequestLink.mockResolvedValue(
      '[#1234](https://github.com/MetaMask/core/pull/1234)',
    );
  });

  it('formats a categorized summary and preserves nested content', async () => {
    expect(await getReleaseLine(changeset, 'minor', options)).toBe(
      '- Add a feature ([#1234](https://github.com/MetaMask/core/pull/1234))\n  - Preserve this detail',
    );
  });

  it('marks only major releases as breaking', async () => {
    expect(await getReleaseLine(changeset, 'major', options)).toBe(
      '- **BREAKING:** Add a feature ([#1234](https://github.com/MetaMask/core/pull/1234))\n  - Preserve this detail',
    );
  });

  it('forwards cwd from options when resolving the pull request link', async () => {
    await getReleaseLine(changeset, 'minor', {
      ...options,
      cwd: '/path/to/repo',
    });

    expect(mockedGetPullRequestLink).toHaveBeenCalledWith(
      changeset,
      'MetaMask/core',
      '/path/to/repo',
    );
  });

  it('leaves out the pull request link if the commit has no pull request number', async () => {
    mockedGetPullRequestLink.mockResolvedValue(undefined);

    expect(await getReleaseLine(changeset, 'minor', options)).toBe(
      '- Add a feature\n  - Preserve this detail',
    );
  });

  it('keeps a second paragraph inside the changelog list item', async () => {
    mockedGetPullRequestLink.mockResolvedValue(undefined);
    expect(
      await getReleaseLine(
        { ...changeset, summary: 'Add a feature.\n\nThis also works offline.' },
        'minor',
        options,
      ),
    ).toBe('- Add a feature.\n\n  This also works offline.');
  });

  it('renders headings and lists inside the same changelog bullet', async () => {
    expect(
      await getReleaseLine(
        {
          ...changeset,
          summary: 'Add a command.\n\n## Usage\n\n1. Run the command.',
        },
        'minor',
        options,
      ),
    ).toBe(
      '- Add a command. ([#1234](https://github.com/MetaMask/core/pull/1234))\n\n  ## Usage\n\n  1. Run the command.',
    );
  });

  it('preserves indentation inside an unindented code fence', async () => {
    mockedGetPullRequestLink.mockResolvedValue(undefined);
    expect(
      await getReleaseLine(
        {
          ...changeset,
          summary:
            'Show the example.\n\n```python\nif ready:\n  run()\n```\n\nMore detail.',
        },
        'minor',
        options,
      ),
    ).toBe(
      '- Show the example.\n\n  ```python\n  if ready:\n    run()\n  ```\n\n  More detail.',
    );
  });

  it('preserves an indented fence and ignores shorter matching markers inside it', async () => {
    mockedGetPullRequestLink.mockResolvedValue(undefined);
    expect(
      await getReleaseLine(
        {
          ...changeset,
          summary:
            'Show the example.\n\n  ~~~~text\n  ~~~\n  ~~~~\n\nMore detail.',
        },
        'minor',
        options,
      ),
    ).toBe(
      '- Show the example.\n\n  ~~~~text\n  ~~~\n  ~~~~\n\n  More detail.',
    );
  });
});

describe('categorizeReleaseLine', () => {
  it('assigns a rendered line to the canonical frontmatter category', () => {
    expect(categorizeReleaseLine('- Add a feature', changeset)).toStrictEqual([
      { category: 'Added', line: '- Add a feature' },
    ]);
  });
});

const dependency: ModCompWithPackage = {
  name: '@metamask/example',
  type: 'major',
  oldVersion: '1.0.0',
  newVersion: '2.0.0',
  changesets: [],
  packageJson: {
    name: '@metamask/example',
    version: '1.0.0',
  },
  dir: '/packages/example',
};

describe('getDependencyReleaseLine', () => {
  it('formats updated dependencies', () => {
    expect(getDependencyReleaseLine([], [dependency], options)).toBe(
      '- Bump `@metamask/example` from `1.0.0` to `2.0.0`',
    );
  });

  it('returns an empty line when no dependencies were updated', () => {
    expect(getDependencyReleaseLine([], [], options)).toBe('');
  });
});

describe('categorizeDependencyReleaseLine', () => {
  it('assigns dependency updates to Changed', () => {
    expect(
      categorizeDependencyReleaseLine(
        '- Bump `@metamask/example` from `1.0.0` to `2.0.0`',
      ),
    ).toStrictEqual([
      {
        category: 'Changed',
        line: '- Bump `@metamask/example` from `1.0.0` to `2.0.0`',
      },
    ]);
  });
});

describe('getVersionHeader', () => {
  it('formats a Keep a Changelog version heading', () => {
    expect(getVersionHeader(dependency)).toBe('## [2.0.0]');
  });
});
