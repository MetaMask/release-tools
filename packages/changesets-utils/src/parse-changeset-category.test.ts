import { describe, expect, it } from 'vitest';

import { parseChangesetCategory } from './parse-changeset-category.js';

describe('parseChangesetCategory', () => {
  it('uses the canonical casing in the changelog', () => {
    expect(parseChangesetCategory('fIXeD')).toBe('Fixed');
  });

  it('reports a missing category', () => {
    expect(() => parseChangesetCategory(undefined)).toThrow(
      expect.objectContaining({ rule: 'missing-category' }),
    );
  });

  it.each(['Unknown', null, ['Fixed']])(
    'reports invalid category %j',
    (value) => {
      expect(() => parseChangesetCategory(value)).toThrow(
        expect.objectContaining({ rule: 'invalid-category' }),
      );
    },
  );
});
