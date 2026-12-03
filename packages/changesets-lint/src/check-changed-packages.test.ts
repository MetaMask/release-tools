import { defaultConfig, readConfig } from '@changesets/config';
import { execa } from 'execa';
import { readFile } from 'node:fs/promises';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { checkChangedPackages } from './check-changed-packages.js';
import type { WorkspacePackage } from './workspace-package-names.js';

vi.mock(import('@changesets/config'), async (importActual) => ({
  ...(await importActual()),
  readConfig: vi.fn(),
}));
vi.mock('execa', () => ({ execa: vi.fn() }));
vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));

const mockedExeca = vi.mocked(execa);
const mockedReadConfig = vi.mocked(readConfig);
const mockedReadFile = vi.mocked(readFile);

const DEFAULT_WORKSPACES: WorkspacePackage[] = [
  { name: '@metamask/root', location: '.', isPrivate: true },
  { name: '@metamask/private', location: 'packages/private', isPrivate: true },
  { name: '@metamask/alpha', location: 'packages/alpha', isPrivate: false },
  { name: '@metamask/beta', location: 'packages/beta', isPrivate: false },
];

type DiffEntry =
  | { status: 'A' | 'M' | 'D'; path: string }
  | { status: `R${string}` | `C${string}`; oldPath: string; newPath: string };

describe('checkChangedPackages', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockedReadConfig.mockRejectedValue(
      Object.assign(new Error('ENOENT'), { code: 'ENOENT' }),
    );
  });

  it('returns no diagnostics when all workspaces are private', async () => {
    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: [
          { name: '@metamask/root', location: '.', isPrivate: true },
        ],
      }),
    ).toStrictEqual([]);

    expect(mockedExeca).not.toHaveBeenCalled();
  });

  it('throws a contextual error when git merge-base fails', async () => {
    const cause = new Error('fatal: Not a valid object name origin/main');
    mockedExeca.mockRejectedValue(cause);

    await expect(
      checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).rejects.toThrow(
      'Could not find a common ancestor between HEAD and origin/main.',
    );
  });

  it('returns no diagnostics when only root, private, or ignored package files changed', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'README.md' },
        { status: 'M', path: 'packages/private/src/index.ts' },
        { status: 'M', path: 'packages/alpha/CHANGELOG.md' },
        { status: 'M', path: 'packages/alpha/docs/guide.md' },
        { status: 'M', path: 'packages/alpha/src/docs/notes.md' },
        { status: 'M', path: 'packages/alpha/tests/helper.ts' },
        { status: 'M', path: 'packages/alpha/src/__tests__/helper.ts' },
        { status: 'M', path: 'packages/alpha/src/index.test.ts' },
        { status: 'M', path: 'packages/alpha/src/index.spec.js' },
      ],
    });
    mockChangesetConfig([
      '**',
      '!CHANGELOG.md',
      '!docs/**',
      '!**/docs/**',
      '!tests/**',
      '!**/tests/**',
      '!__tests__/**',
      '!**/__tests__/**',
      '!**/*.test.*',
      '!**/*.spec.*',
    ]);

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([]);

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES.filter(
          ({ location }) => location !== '.',
        ),
      }),
    ).toStrictEqual([]);
  });

  it('checks root files in a polyrepo and ignores non-consumer root files', async () => {
    const polyrepoWorkspaces: WorkspacePackage[] = [
      { name: '@metamask/pkg', location: '.', isPrivate: false },
    ];

    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'CHANGELOG.md' },
        { status: 'M', path: 'docs/guide.md' },
        { status: 'M', path: 'tests/helper.ts' },
        { status: 'M', path: 'src/index.test.ts' },
        { status: 'M', path: '.github/workflows/ci.yml' },
        { status: 'M', path: 'package.json' },
      ],
      gitFiles: {
        'base-sha:package.json': JSON.stringify({
          name: '@metamask/pkg',
          version: '1.0.0',
        }),
        'HEAD:package.json': JSON.stringify({
          name: '@metamask/pkg',
          version: '1.0.1',
        }),
      },
    });
    mockChangesetConfig([
      '**',
      '!CHANGELOG.md',
      '!docs/**',
      '!tests/**',
      '!**/*.test.*',
    ]);

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: polyrepoWorkspaces,
      }),
    ).toStrictEqual([]);

    mockGitCommands({
      diffEntries: [{ status: 'M', path: 'src/index.ts' }],
    });
    mockedReadConfig.mockRejectedValue(
      Object.assign(new Error('ENOENT'), { code: 'ENOENT' }),
    );

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: polyrepoWorkspaces,
      }),
    ).toStrictEqual([
      {
        rule: 'missing-changeset',
        packageName: '@metamask/pkg',
        message:
          'The package @metamask/pkg changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
    ]);
  });

  it('ignores package.json deletions and version-only or devDependencies-only edits', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'packages/alpha/package.json' },
        { status: 'D', path: 'packages/beta/package.json' },
      ],
      gitFiles: {
        'base-sha:packages/alpha/package.json': JSON.stringify({
          name: '@metamask/alpha',
          version: '1.0.0',
          dependencies: { foo: '^1.0.0' },
          devDependencies: { vitest: '^4.0.0' },
        }),
        'HEAD:packages/alpha/package.json': JSON.stringify({
          name: '@metamask/alpha',
          version: '1.0.1',
          dependencies: { foo: '^1.0.0' },
          devDependencies: { vitest: '^5.0.0' },
        }),
      },
    });

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([]);
  });

  it('requires a changeset when a new package.json is added or dependencies change', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'packages/alpha/package.json' },
        { status: 'A', path: 'packages/beta/package.json' },
      ],
      gitFiles: {
        'base-sha:packages/alpha/package.json': JSON.stringify({
          name: '@metamask/alpha',
          version: '1.0.0',
          dependencies: { foo: '^1.0.0' },
        }),
        'HEAD:packages/alpha/package.json': JSON.stringify({
          name: '@metamask/alpha',
          version: '1.0.0',
          dependencies: { foo: '^2.0.0' },
        }),
        'HEAD:packages/beta/package.json': JSON.stringify({
          name: '@metamask/beta',
          version: '0.1.0',
        }),
      },
    });

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([
      {
        rule: 'missing-changeset',
        packageName: '@metamask/alpha',
        message:
          'The package @metamask/alpha changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
      {
        rule: 'missing-changeset',
        packageName: '@metamask/beta',
        message:
          'The package @metamask/beta changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
    ]);
  });

  it('throws when package.json does not parse to a JSON object', async () => {
    mockGitCommands({
      diffEntries: [{ status: 'M', path: 'packages/alpha/package.json' }],
      gitFiles: {
        'base-sha:packages/alpha/package.json': '[]',
        'HEAD:packages/alpha/package.json': '{}',
      },
    });

    await expect(
      checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).rejects.toThrow('Expected package.json to contain a JSON object.');
  });

  it('matches nested and root public workspaces in innermost-first order', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'src/index.ts' },
        { status: 'M', path: 'packages/alpha/src/index.ts' },
        { status: 'M', path: 'packages/alpha/sub/src/index.ts' },
      ],
    });

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: [
          {
            name: '@metamask/alpha',
            location: 'packages/alpha',
            isPrivate: false,
          },
          { name: '@metamask/root', location: '.', isPrivate: false },
          {
            name: '@metamask/alpha-sub',
            location: 'packages/alpha/sub',
            isPrivate: false,
          },
        ],
      }),
    ).toStrictEqual([
      {
        rule: 'missing-changeset',
        packageName: '@metamask/alpha',
        message:
          'The package @metamask/alpha changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
      {
        rule: 'missing-changeset',
        packageName: '@metamask/alpha-sub',
        message:
          'The package @metamask/alpha-sub changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
      {
        rule: 'missing-changeset',
        packageName: '@metamask/root',
        message:
          'The package @metamask/root changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
    ]);
  });

  it('ignores changes inside private workspaces nested within public workspaces', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'packages/private/src/index.ts' },
        { status: 'M', path: 'packages/alpha/demo/src/index.ts' },
      ],
    });

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: [
          { name: '@metamask/root', location: '.', isPrivate: false },
          {
            name: '@metamask/private',
            location: 'packages/private',
            isPrivate: true,
          },
          {
            name: '@metamask/alpha',
            location: 'packages/alpha',
            isPrivate: false,
          },
          {
            name: '@metamask/alpha-demo',
            location: 'packages/alpha/demo',
            isPrivate: true,
          },
        ],
      }),
    ).toStrictEqual([]);
  });

  it('handles renamed, copied, deleted, and spaced paths from NUL-delimited git diff', async () => {
    mockGitCommands({
      diffEntries: [
        {
          status: 'R100',
          oldPath: 'packages/alpha/src/old name.ts',
          newPath: 'packages/beta/src/new name.ts',
        },
        {
          status: 'C100',
          oldPath: 'packages/alpha/src/old name.ts',
          newPath: '.changeset/copied-alpha.md',
        },
        { status: 'D', path: '.changeset/deleted-beta.md' },
      ],
    });
    mockFileReads({
      '/repo/.changeset/copied-alpha.md':
        '---\n"@metamask/alpha": patch\n---\n\n## Changed\n\n- Rename file\n',
    });

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([
      {
        rule: 'missing-changeset',
        packageName: '@metamask/beta',
        message:
          'The package @metamask/beta changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
    ]);
  });

  it('uses changedFilePatterns from .changeset/config.json with ordered negation and defaults to ["**"]', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'packages/alpha/docs/api.md' },
        { status: 'M', path: 'packages/alpha/docs/guide.md' },
        { status: 'M', path: 'packages/beta/README.md' },
      ],
    });
    mockChangesetConfig(['src/**', 'docs/**', '!docs/guide.md', '!README.md']);

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([
      {
        rule: 'missing-changeset',
        packageName: '@metamask/alpha',
        message:
          'The package @metamask/alpha changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
    ]);

    expect(mockedReadConfig).toHaveBeenCalledWith('/repo', {
      rootDir: '/repo',
      packages: [
        {
          dir: '/repo',
          packageJson: {
            name: '@metamask/root',
            version: '0.0.0',
            private: true,
          },
        },
        {
          dir: '/repo/packages/private',
          packageJson: {
            name: '@metamask/private',
            version: '0.0.0',
            private: true,
          },
        },
        {
          dir: '/repo/packages/alpha',
          packageJson: {
            name: '@metamask/alpha',
            version: '0.0.0',
            private: false,
          },
        },
        {
          dir: '/repo/packages/beta',
          packageJson: {
            name: '@metamask/beta',
            version: '0.0.0',
            private: false,
          },
        },
      ],
      tool: { type: 'yarn' },
    });

    mockGitCommands({
      diffEntries: [{ status: 'M', path: 'packages/alpha/docs/guide.md' }],
    });
    mockChangesetConfig(defaultConfig.changedFilePatterns);

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([
      {
        rule: 'missing-changeset',
        packageName: '@metamask/alpha',
        message:
          'The package @metamask/alpha changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
    ]);
  });

  it('throws when .changeset/config.json cannot be read or parsed', async () => {
    mockGitCommands({});
    mockedReadConfig.mockRejectedValue(
      Object.assign(new Error('permission denied'), { code: 'EACCES' }),
    );

    await expect(
      checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).rejects.toThrow(
      'Could not read Changesets configuration at .changeset/config.json.',
    );
  });

  it('throws when .changeset/config.json fails validation', async () => {
    mockGitCommands({});
    mockedReadConfig.mockResolvedValue({
      config: undefined,
      warnings: [],
      errors: ['changedFilePatterns.1: Invalid type'],
    });

    await expect(
      checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).rejects.toThrow(
      'Invalid Changesets configuration at .changeset/config.json: changedFilePatterns.1: Invalid type',
    );
  });

  it('checks each changed package once and requires a valid non-none changeset bump', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'packages/alpha/src/a.ts' },
        { status: 'M', path: 'packages/alpha/src/b.ts' },
        { status: 'M', path: 'packages/beta/src/index.ts' },
        { status: 'A', path: '.changeset/README.md' },
        { status: 'A', path: '.changeset/cover-alpha.md' },
        { status: 'M', path: '.changeset/none-beta.md' },
      ],
    });
    mockFileReads({
      '/repo/.changeset/cover-alpha.md':
        '---\n"@metamask/alpha": minor\n---\n\n## Added\n\n- Add feature\n',
      '/repo/.changeset/none-beta.md':
        '---\n"@metamask/beta": none\n"@metamask/gamma": 123\n---\n\n## Changed\n\n- Ignore\n',
    });

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([
      {
        rule: 'missing-changeset',
        packageName: '@metamask/beta',
        message:
          'The package @metamask/beta changed without a matching Changeset.',
        hint: 'Run `yarn changeset` to add a Changeset for this package.',
      },
    ]);
  });

  it('passes when all changed packages are covered by added or modified changesets', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'packages/alpha/src/index.ts' },
        { status: 'M', path: 'packages/beta/src/index.ts' },
        { status: 'A', path: '.changeset/release.md' },
      ],
    });
    mockFileReads({
      '/repo/.changeset/release.md':
        '---\n"@metamask/alpha": patch\n"@metamask/beta": major\n---\n\n## Changed\n\n- Update both\n',
    });

    expect(
      await checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).toStrictEqual([]);
  });

  it('throws a contextual error when an added or modified changeset cannot be read', async () => {
    mockGitCommands({
      diffEntries: [
        { status: 'M', path: 'packages/alpha/src/index.ts' },
        { status: 'A', path: '.changeset/broken.md' },
      ],
    });
    mockFileReads({
      '/repo/.changeset/broken.md': new Error('permission denied'),
    });

    await expect(
      checkChangedPackages({
        repositoryDirectory: '/repo',
        since: 'origin/main',
        workspaces: DEFAULT_WORKSPACES,
      }),
    ).rejects.toThrow('Could not read Changeset file .changeset/broken.md.');
  });
});

/**
 * Encodes diff entries into `git diff --name-status -z` stdout format.
 *
 * @param entries - The diff entries to encode.
 * @returns The NUL-delimited git output.
 */
function encodeDiffEntries(entries: readonly DiffEntry[]): string {
  if (entries.length === 0) {
    return '';
  }

  return `${entries
    .map((entry) =>
      'path' in entry
        ? `${entry.status}\0${entry.path}`
        : `${entry.status}\0${entry.oldPath}\0${entry.newPath}`,
    )
    .join('\0')}\0`;
}

/**
 * Configures mocked `execa` responses for git commands.
 *
 * @param options - Mock git command outputs.
 * @param options.mergeBase - Commit SHA returned by `git merge-base`.
 * @param options.diffEntries - Entries returned by `git diff --name-status -z`.
 * @param options.gitFiles - Map of `<rev>:<path>` to file contents.
 */
function mockGitCommands({
  mergeBase = 'base-sha',
  diffEntries = [],
  gitFiles = {},
}: {
  mergeBase?: string;
  diffEntries?: readonly DiffEntry[];
  gitFiles?: Record<string, string>;
}): void {
  // @ts-expect-error - Mocked execa implementation only returns stdout.
  mockedExeca.mockImplementation(async (_cmd: string, args: string[]) => {
    if (args[0] === 'merge-base') {
      return { stdout: `${mergeBase}\n` };
    }
    if (args[0] === 'diff') {
      return { stdout: encodeDiffEntries(diffEntries) };
    }
    if (args[0] === 'show') {
      const spec = args[1];
      if (Object.hasOwn(gitFiles, spec)) {
        return { stdout: gitFiles[spec] };
      }
      throw new Error(`Missing git object ${spec}`);
    }
    throw new Error(`Unexpected git call: ${args.join(' ')}`);
  });
}

/**
 * Configures mocked `readConfig` responses with the given `changedFilePatterns`.
 *
 * @param changedFilePatterns - Patterns to return from `readConfig`.
 */
function mockChangesetConfig(changedFilePatterns: readonly string[]): void {
  mockedReadConfig.mockResolvedValue({
    config: { ...defaultConfig, changedFilePatterns },
    warnings: [],
    errors: undefined,
  });
}

/**
 * Configures mocked `readFile` responses by file path.
 *
 * @param files - Map of file path to string contents or error to throw.
 */
function mockFileReads(files: Record<string, string | Error> = {}): void {
  // @ts-expect-error - Mocked readFile only receives string paths.
  mockedReadFile.mockImplementation(async (filePath: string) => {
    if (Object.hasOwn(files, filePath)) {
      const value = files[filePath];
      if (value instanceof Error) {
        throw value;
      }
      return value;
    }

    throw new Error(`Unexpected readFile call: ${filePath}`);
  });
}
