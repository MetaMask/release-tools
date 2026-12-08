import type { NewChangesetWithCommit } from '@changesets/types';
import { execa } from 'execa';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  extractPullRequestNumber,
  getPullRequestLink,
} from './resolve-pull-request.js';

vi.mock('execa', () => ({
  execa: vi.fn(),
}));

const mockedExeca = vi.mocked(execa);

const changeset = {
  id: 'quick-lions-devour',
  metadata: { category: 'Added' },
  summary: 'Add a feature',
  releases: [{ name: 'pkg-a', type: 'minor' }],
  commit: 'abc1234',
} as NewChangesetWithCommit;

describe('extractPullRequestNumber', () => {
  it('extracts a number from a squash-merge subject', () => {
    expect(extractPullRequestNumber('Add a feature (#1234)')).toBe('1234');
  });

  it('extracts a number from a merge-commit subject', () => {
    expect(
      extractPullRequestNumber('Merge pull request #1234 from owner/feature'),
    ).toBe('1234');
  });

  it('returns undefined when a subject has no pull request number', () => {
    expect(extractPullRequestNumber('Add a feature')).toBeUndefined();
  });
});

describe('getPullRequestLink', () => {
  beforeEach(() => {
    mockedExeca.mockReset();
  });

  it('uses the explicit pull request instead of the changeset commit', async () => {
    expect(
      await getPullRequestLink(
        { ...changeset, metadata: { category: 'Added', pullRequest: 5678 } },
        'MetaMask/core',
      ),
    ).toBe('[#5678](https://github.com/MetaMask/core/pull/5678)');
    expect(mockedExeca).not.toHaveBeenCalled();
  });

  it('uses the explicit pull request even without a commit', async () => {
    const withoutCommit = { ...changeset, metadata: { pullRequest: 5678 } };
    delete withoutCommit.commit;
    expect(await getPullRequestLink(withoutCommit, 'MetaMask/core')).toBe(
      '[#5678](https://github.com/MetaMask/core/pull/5678)',
    );
  });

  it('rejects invalid explicit pull requests before looking up the commit', async () => {
    await expect(
      getPullRequestLink(
        { ...changeset, metadata: { pullRequest: '#5678' } },
        'MetaMask/core',
      ),
    ).rejects.toThrow('`_.pullRequest`');
    expect(mockedExeca).not.toHaveBeenCalled();
  });

  it('reads the commit subject and returns a pull request link', async () => {
    mockedExeca.mockResolvedValue({ stdout: 'Add a feature (#1234)' } as never);

    expect(await getPullRequestLink(changeset, 'MetaMask/core')).toBe(
      '[#1234](https://github.com/MetaMask/core/pull/1234)',
    );
    expect(mockedExeca).toHaveBeenCalledWith(
      'git',
      ['show', '-s', '--format=%s', 'abc1234'],
      undefined,
    );
  });

  it('passes cwd to git when provided', async () => {
    mockedExeca.mockResolvedValue({ stdout: 'Add a feature (#1234)' } as never);

    expect(
      await getPullRequestLink(changeset, 'MetaMask/core', '/path/to/repo'),
    ).toBe('[#1234](https://github.com/MetaMask/core/pull/1234)');
    expect(mockedExeca).toHaveBeenCalledWith(
      'git',
      ['show', '-s', '--format=%s', 'abc1234'],
      { cwd: '/path/to/repo' },
    );
  });

  it('returns undefined when the commit subject has no pull request number', async () => {
    mockedExeca.mockResolvedValue({ stdout: 'Add a feature' } as never);

    expect(
      await getPullRequestLink(changeset, 'MetaMask/core'),
    ).toBeUndefined();
  });

  it('throws when the changeset has no commit', async () => {
    const withoutCommit = { ...changeset };
    delete withoutCommit.commit;
    await expect(
      getPullRequestLink(withoutCommit, 'MetaMask/core'),
    ).rejects.toThrow('quick-lions-devour has no commit');
  });

  it('throws when git cannot read the commit', async () => {
    mockedExeca.mockRejectedValue(new Error('unknown revision'));
    await expect(
      getPullRequestLink(changeset, 'MetaMask/core'),
    ).rejects.toThrow(
      'Could not read commit abc1234 for changeset quick-lions-devour',
    );
  });

  it('throws when git returns an empty subject', async () => {
    mockedExeca.mockResolvedValue({ stdout: '  ' } as never);
    await expect(
      getPullRequestLink(changeset, 'MetaMask/core'),
    ).rejects.toThrow(
      'Could not read commit abc1234 for changeset quick-lions-devour',
    );
  });
});
