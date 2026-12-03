import { execa } from 'execa';
import isEqual from 'lodash/isEqual.js';
import omit from 'lodash/omit.js';
import { minimatch } from 'minimatch';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { isChangesetPath } from './changeset-paths.js';
import type { LintDiagnostic } from './diagnostics.js';
import { parseChangesetFile } from './parse-changeset-file.js';
import { VALID_BUMP_TYPES } from './validate-changeset-file.js';
import type { WorkspacePackage } from './workspace-package-names.js';

const DEFAULT_CHANGED_FILE_PATTERNS: readonly string[] = [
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
];

export type CheckChangedPackagesOptions = {
  repositoryDirectory: string;
  since: string;
  workspaces: readonly WorkspacePackage[];
  changedFilePatterns?: readonly string[] | undefined;
};

/**
 * Checks whether a package-relative file path matches `changedFilePatterns`
 * using ordered `!` negation semantics.
 *
 * @param relativePath - The file path relative to the workspace directory.
 * @param changedFilePatterns - Ordered glob patterns, where `!` excludes matches.
 * @returns Whether changes to the file count as package changes.
 */
function isIncludedPackageFile(
  relativePath: string,
  changedFilePatterns: readonly string[],
): boolean {
  let isIncluded = false;

  for (const pattern of changedFilePatterns) {
    if (pattern.startsWith('!')) {
      if (isIncluded && minimatch(relativePath, pattern.slice(1))) {
        isIncluded = false;
      }
    } else if (!isIncluded && minimatch(relativePath, pattern)) {
      isIncluded = true;
    }
  }

  return isIncluded;
}

/**
 * Reads `changedFilePatterns` from `.changeset/config.json`, falling back to
 * {@link DEFAULT_CHANGED_FILE_PATTERNS} when the config or field is absent.
 *
 * @param repositoryDirectory - The repository root directory.
 * @returns The configured or default changed-file patterns.
 */
async function readChangedFilePatterns(
  repositoryDirectory: string,
): Promise<readonly string[]> {
  const configPath = path.join(
    repositoryDirectory,
    '.changeset',
    'config.json',
  );
  let rawContent: string;
  try {
    rawContent = await readFile(configPath, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return DEFAULT_CHANGED_FILE_PATTERNS;
    }
    throw new Error(
      'Could not read Changesets configuration at .changeset/config.json.',
      { cause: error },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch (error) {
    throw new Error(
      'Could not parse Changesets configuration at .changeset/config.json.',
      { cause: error },
    );
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(
      'Expected .changeset/config.json to contain a JSON object.',
    );
  }

  if (
    !('changedFilePatterns' in parsed) ||
    parsed.changedFilePatterns === undefined
  ) {
    return DEFAULT_CHANGED_FILE_PATTERNS;
  }

  if (
    !Array.isArray(parsed.changedFilePatterns) ||
    !parsed.changedFilePatterns.every(
      (pattern): pattern is string => typeof pattern === 'string',
    )
  ) {
    throw new Error(
      'Expected changedFilePatterns in .changeset/config.json to be an array of strings.',
    );
  }

  return parsed.changedFilePatterns;
}

/**
 * Parses a JSON manifest and strips fields that do not affect consumers.
 *
 * @param rawContent - The raw `package.json` string.
 * @returns The consumer-facing manifest fields.
 */
function parseConsumerManifestFields(rawContent: string): object {
  const parsed: unknown = JSON.parse(rawContent);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Expected package.json to contain a JSON object.');
  }

  return omit(parsed, ['version', 'devDependencies']);
}

/**
 * Checks whether a `package.json` file changed beyond `version` and
 * `devDependencies`.
 *
 * @param baseContent - The `package.json` content at the merge base, or
 * `undefined` if absent.
 * @param headContent - The `package.json` content at `HEAD`, or `undefined` if
 * deleted.
 * @returns Whether consumer-facing manifest fields changed.
 */
function hasConsumerFacingPackageJsonChange(
  baseContent: string | undefined,
  headContent: string | undefined,
): boolean {
  if (headContent === undefined) {
    return false;
  }

  if (baseContent === undefined) {
    return true;
  }

  return !isEqual(
    parseConsumerManifestFields(baseContent),
    parseConsumerManifestFields(headContent),
  );
}

/**
 * Finds the merge base between `since` and `HEAD`.
 *
 * @param repositoryDirectory - The repository root directory.
 * @param since - The base git ref or commit SHA.
 * @returns The merge-base commit SHA.
 */
async function getMergeBase(
  repositoryDirectory: string,
  since: string,
): Promise<string> {
  try {
    const { stdout } = await execa('git', ['merge-base', since, 'HEAD'], {
      cwd: repositoryDirectory,
    });
    return stdout.trim();
  } catch (error) {
    throw new Error(
      `Could not find a common ancestor between HEAD and ${since}.`,
      { cause: error },
    );
  }
}

/**
 * Lists repository-relative files changed between `mergeBase` and `HEAD`,
 * separating all changed paths from added, modified, renamed, or copied target
 * paths.
 *
 * @param repositoryDirectory - The repository root directory.
 * @param mergeBase - The merge-base commit SHA.
 * @returns All changed file paths and added or modified target paths.
 */
async function getDiffFiles(
  repositoryDirectory: string,
  mergeBase: string,
): Promise<{ changedFiles: string[]; addedModifiedFiles: string[] }> {
  const { stdout } = await execa(
    'git',
    ['diff', '--name-status', '-z', mergeBase, 'HEAD'],
    { cwd: repositoryDirectory },
  );

  const tokens = stdout.split('\0');
  const changedFiles: string[] = [];
  const addedModifiedFiles: string[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const status = tokens[index];
    if (status === '') {
      continue;
    }

    if (status.startsWith('R') || status.startsWith('C')) {
      const oldPath = tokens[index + 1];
      const newPath = tokens[index + 2];
      index += 2;
      changedFiles.push(oldPath, newPath);
      addedModifiedFiles.push(newPath);
    } else {
      const filePath = tokens[index + 1];
      index += 1;
      changedFiles.push(filePath);
      if (status === 'A' || status === 'M') {
        addedModifiedFiles.push(filePath);
      }
    }
  }

  return { changedFiles, addedModifiedFiles };
}

/**
 * Reads a file at a git revision, or returns `undefined` if it does not exist.
 *
 * @param repositoryDirectory - The repository root directory.
 * @param revision - The git revision.
 * @param filePath - The repository-relative file path.
 * @returns The file contents, or `undefined` if absent.
 */
async function readGitFileAtRevision(
  repositoryDirectory: string,
  revision: string,
  filePath: string,
): Promise<string | undefined> {
  try {
    const { stdout } = await execa('git', ['show', `${revision}:${filePath}`], {
      cwd: repositoryDirectory,
    });
    return stdout;
  } catch {
    return undefined;
  }
}

/**
 * Matches a repository-relative file path to its innermost non-private
 * workspace.
 *
 * @param workspaces - Non-private workspaces sorted deepest-first.
 * @param filePath - The repository-relative file path.
 * @returns The matching workspace and path relative to it, or `undefined`.
 */
function matchWorkspace(
  workspaces: readonly WorkspacePackage[],
  filePath: string,
): { workspace: WorkspacePackage; relativePath: string } | undefined {
  for (const workspace of workspaces) {
    if (workspace.location === '.') {
      return { workspace, relativePath: filePath };
    }
    if (filePath.startsWith(`${workspace.location}/`)) {
      return {
        workspace,
        relativePath: filePath.slice(workspace.location.length + 1),
      };
    }
  }
  return undefined;
}

/**
 * Checks that every non-private workspace with consumer-facing changes since
 * `since` is covered by an added or modified Changeset file.
 *
 * @param options - The repository and check options.
 * @param options.repositoryDirectory - The repository root directory.
 * @param options.since - The base git ref or commit SHA.
 * @param options.workspaces - All discovered workspace packages.
 * @param options.changedFilePatterns - Optional glob patterns overriding
 * `.changeset/config.json`.
 * @returns Diagnostics for changed packages without a Changeset.
 */
export async function checkChangedPackages({
  repositoryDirectory,
  since,
  workspaces,
  changedFilePatterns,
}: CheckChangedPackagesOptions): Promise<LintDiagnostic[]> {
  const publicWorkspaces = workspaces
    .filter(({ isPrivate }) => !isPrivate)
    .toSorted((left, right) => {
      if (left.location === '.') {
        return 1;
      }
      if (right.location === '.') {
        return -1;
      }
      return right.location.length - left.location.length;
    });

  if (publicWorkspaces.length === 0) {
    return [];
  }

  const [mergeBase, resolvedPatterns] = await Promise.all([
    getMergeBase(repositoryDirectory, since),
    changedFilePatterns ?? readChangedFilePatterns(repositoryDirectory),
  ]);
  const { changedFiles, addedModifiedFiles } = await getDiffFiles(
    repositoryDirectory,
    mergeBase,
  );

  const changedPackages = new Set<string>();
  for (const filePath of changedFiles) {
    const match = matchWorkspace(publicWorkspaces, filePath);
    if (!match || changedPackages.has(match.workspace.name)) {
      continue;
    }

    if (!isIncludedPackageFile(match.relativePath, resolvedPatterns)) {
      continue;
    }

    if (match.relativePath === 'package.json') {
      const [baseContent, headContent] = await Promise.all([
        readGitFileAtRevision(repositoryDirectory, mergeBase, filePath),
        readGitFileAtRevision(repositoryDirectory, 'HEAD', filePath),
      ]);
      if (!hasConsumerFacingPackageJsonChange(baseContent, headContent)) {
        continue;
      }
    }

    changedPackages.add(match.workspace.name);
  }

  if (changedPackages.size === 0) {
    return [];
  }

  const coveredPackages = new Set<string>();
  const changesetPaths = addedModifiedFiles.filter(isChangesetPath);

  for (const filePath of changesetPaths) {
    let contents: string;
    try {
      contents = await readFile(
        path.join(repositoryDirectory, filePath),
        'utf8',
      );
    } catch (error) {
      throw new Error(`Could not read Changeset file ${filePath}.`, {
        cause: error,
      });
    }

    const parsed = parseChangesetFile(contents);
    for (const { packageName, bumpType } of parsed.packageChanges) {
      if (typeof bumpType === 'string' && VALID_BUMP_TYPES.has(bumpType)) {
        coveredPackages.add(packageName);
      }
    }
  }

  return [...changedPackages]
    .filter((packageName) => !coveredPackages.has(packageName))
    .toSorted((left, right) => left.localeCompare(right))
    .map((packageName) => ({
      rule: 'missing-changeset',
      packageName,
      message: `The package ${packageName} changed without a matching Changeset.`,
      hint: 'Run `yarn changeset` to add a Changeset for this package.',
    }));
}
