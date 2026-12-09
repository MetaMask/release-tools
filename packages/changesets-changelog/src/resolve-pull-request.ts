import type { NewChangesetWithCommit } from '@changesets/types';
import { parseChangesetPullRequest } from '@metamask/changesets-utils';
import { execa } from 'execa';

const SQUASH_MERGE_PR_PATTERN = /\(#(\d+)\)$/u;
const MERGE_COMMIT_PR_PATTERN = /Merge pull request #(\d+) from/iu;

/**
 * Extracts a pull request number from a Git commit subject.
 *
 * @param subject - The Git commit subject.
 * @returns The pull request number, or undefined if the subject has none.
 */
export function extractPullRequestNumber(subject: string): string | undefined {
  const match =
    subject.match(SQUASH_MERGE_PR_PATTERN) ??
    subject.match(MERGE_COMMIT_PR_PATTERN);

  return match?.[1];
}

/**
 * Resolves a pull request link from metadata, then falls back to local Git.
 *
 * @param changeset - The changeset with metadata and an optional Git commit.
 * @param repository - The GitHub repository in `owner/repo` form.
 * @param cwd - The repository directory in which to run `git`.
 * @returns The Markdown pull request link, or undefined if the commit subject
 * has no pull request number.
 */
export async function getPullRequestLink(
  changeset: NewChangesetWithCommit,
  repository: string,
  cwd?: string,
): Promise<string | undefined> {
  const explicitPullRequest = parseChangesetPullRequest(
    changeset.metadata?.pullRequest,
  );
  if (explicitPullRequest !== undefined) {
    return formatPullRequestLink(repository, explicitPullRequest);
  }

  if (!changeset.commit) {
    throw new Error(`Changeset ${changeset.id} has no commit`);
  }

  let subject: string;
  try {
    ({ stdout: subject } = await execa(
      'git',
      ['show', '-s', '--format=%s', changeset.commit],
      cwd === undefined ? undefined : { cwd },
    ));
  } catch (error) {
    throw new Error(
      `Could not read commit ${changeset.commit} for changeset ${changeset.id}`,
      { cause: error },
    );
  }

  if (!subject.trim()) {
    throw new Error(
      `Could not read commit ${changeset.commit} for changeset ${changeset.id}: empty subject`,
    );
  }

  const pullRequestNumber = extractPullRequestNumber(subject.trim());
  return pullRequestNumber === undefined
    ? undefined
    : formatPullRequestLink(repository, pullRequestNumber);
}

/**
 * Builds a Markdown link to a pull request in the configured repository.
 *
 * @param repository - The GitHub repository in `owner/repo` form.
 * @param pullRequest - The pull request number.
 * @returns The Markdown pull request link.
 */
function formatPullRequestLink(
  repository: string,
  pullRequest: string | number,
): string {
  return `[#${pullRequest}](https://github.com/${repository}/pull/${pullRequest})`;
}
