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

  it('nests headings and lists in the changelog entry', () => {
    expect(
      parseChangesetSummary(
        'Add a command.\n\n## Usage\n\n1. Run the command.',
      ),
    ).toBe('Add a command.\n\n  ## Usage\n\n  1. Run the command.');
  });

  it('reports the rule and line for an empty summary', () => {
    expect(() => parseChangesetSummary('\n  \n')).toThrow(GrammarError);
    expect(() => parseChangesetSummary('\n  \n')).toThrow(
      expect.objectContaining({ rule: 'empty-summary', line: 1 }),
    );
  });
});
