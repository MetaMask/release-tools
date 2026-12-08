import { describe, expect, it } from 'vitest';

import { GrammarError } from './grammar-error.js';
import { parseChangesetSummary } from './parse-changeset-summary.js';

describe('parseChangesetSummary', () => {
  it('nests continuation prose and preserves literal Markdown inside fences', () => {
    expect(
      parseChangesetSummary(
        'Show the example.\n\n```python\n# A comment\nif ready:\n  run()\n\n```\nMore detail.',
      ),
    ).toBe(
      'Show the example.\n\n  ```python\n  # A comment\n  if ready:\n    run()\n\n  ```\n  More detail.',
    );
  });

  it('keeps already indented fences and only closes them on a matching marker', () => {
    expect(
      parseChangesetSummary(
        'Show the example.\n  ~~~~text\n  ```\n  ~~~\n  ~~~~~\nMore detail.',
      ),
    ).toBe(
      'Show the example.\n  ~~~~text\n  ```\n  ~~~\n  ~~~~~\n  More detail.',
    );
  });

  it('preserves Markdown, nested detail, and continuation lines', () => {
    expect(
      parseChangesetSummary(
        ' \r\n\r\nChange the `client` API\r\n  - Remove the old method\r\n  Callers must migrate.\r\n \r\n',
      ),
    ).toBe(
      'Change the `client` API\n  - Remove the old method\n  Callers must migrate.',
    );
  });

  it.each([
    ['\n  \n', 'empty-summary', 1],
    ['## Added\n- Add a command', 'unexpected-heading', 1],
    ['Add a command\n\n## Fixed', 'unexpected-heading', 3],
    ['- Add a command', 'unexpected-list-item', 1],
    ['Fix A\n - Fix B', 'unexpected-list-item', 2],
    ['Fix A\n ## Fixed', 'unexpected-heading', 2],
    ['Add a command\n+ Add another command', 'unexpected-list-item', 2],
  ])('reports the rule and line for %j', (summary, rule, line) => {
    expect(() => parseChangesetSummary(summary)).toThrow(GrammarError);
    expect(() => parseChangesetSummary(summary)).toThrow(
      expect.objectContaining({ rule, line }),
    );
  });
});
