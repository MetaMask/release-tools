import { GrammarError } from './grammar-error.js';

/**
 * Reads an optional pull request number from Changesets metadata.
 *
 * @param value - The value of `_.pullRequest` in the frontmatter.
 * @returns The pull request number, or undefined if omitted.
 * @throws {GrammarError} If the value is not a positive safe integer.
 */
export function parseChangesetPullRequest(value: unknown): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new GrammarError(
      'The changeset frontmatter field `_.pullRequest` must be a positive integer.',
      1,
      'invalid-pull-request',
      'Use a number such as `pullRequest: 123`, without quotes or a `#` prefix.',
    );
  }
  return value;
}
