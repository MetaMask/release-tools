import { describe, expect, it } from 'vitest';

import { parseChangesetPullRequest } from './parse-changeset-pull-request.js';

describe('parseChangesetPullRequest', () => {
  it('accepts an omitted pull request', () => {
    expect(parseChangesetPullRequest(undefined)).toBeUndefined();
  });

  it('returns a positive integer pull request number', () => {
    expect(parseChangesetPullRequest(123)).toBe(123);
  });

  it.each(['123', null, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid pull request %j',
    (value) => {
      expect(() => parseChangesetPullRequest(value)).toThrow(
        expect.objectContaining({ rule: 'invalid-pull-request' }),
      );
    },
  );
});
