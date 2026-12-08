import { CATEGORIES } from './categories.js';
import type { ChangesetCategory } from './categories.js';
import { GrammarError } from './grammar-error.js';

const CATEGORY_HINT = `Set \`_.category\` to one of: ${CATEGORIES.join(', ')}.`;

/**
 * Reads a changelog category from Changesets metadata, using canonical casing.
 *
 * @param category - The value of `_.category` in the frontmatter.
 * @returns The canonical changelog category.
 */
export function parseChangesetCategory(category: unknown): ChangesetCategory {
  const normalised =
    typeof category === 'string' ? category.toLowerCase() : undefined;
  const match = CATEGORIES.find(
    (candidate) => candidate.toLowerCase() === normalised,
  );
  if (match === undefined) {
    throw new GrammarError(
      category === undefined
        ? 'The changeset frontmatter must include `_.category`.'
        : 'The changeset frontmatter category is not supported.',
      1,
      category === undefined ? 'missing-category' : 'invalid-category',
      CATEGORY_HINT,
    );
  }
  return match;
}
