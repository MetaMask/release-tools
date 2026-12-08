import { CATEGORIES } from '@metamask/changesets-utils';
import { describe, expect, it } from 'vitest';

import { validateChangesetFile } from './validate-changeset-file.js';

const path = '.changeset/example.md';
const workspacePackageNames = new Set(['@metamask/example', '@metamask/other']);

describe('validateChangesetFile', () => {
  it('rejects an invalid pull request inherited from a YAML merge', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/example': patch\n_:\n  category: Fixed\n  !!merge <<: { pullRequest: bad }",
          'Fix it',
        ),
        workspacePackageNames,
      }),
    ).toStrictEqual([
      expect.objectContaining({ rule: 'invalid-pull-request', line: 3 }),
    ]);
  });

  it('accepts a positive integer pull request number', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/example': patch\n_:\n  category: Fixed\n  pullRequest: 5678",
          'Fix it',
        ),
        workspacePackageNames,
      }),
    ).toStrictEqual([]);
  });

  it.each(['0', '-1', '1.5', '"5678"', 'null', '9007199254740992'])(
    'reports invalid pull request %s on its line',
    (pullRequest) => {
      expect(
        validateChangesetFile({
          path,
          contents: changeset(
            `'@metamask/example': patch\n_:\n  category: Fixed\n  pullRequest: ${pullRequest}`,
            'Fix it',
          ),
          workspacePackageNames,
        }),
      ).toStrictEqual([
        expect.objectContaining({ rule: 'invalid-pull-request', line: 5 }),
      ]);
    },
  );

  it('accepts a category alongside unrelated metadata and a plain summary', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/example': patch\n_:\n  category: fixed\n  custom: [one, two]",
          'Fix an example\n  - Preserve this detail',
        ),
        workspacePackageNames,
      }),
    ).toStrictEqual([]);
  });

  it('reports a missing metadata category even when the body has a legacy heading', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset("'@metamask/example': patch", '## Fixed\n- Fix it'),
        workspacePackageNames,
      }),
    ).toContainEqual(expect.objectContaining({ rule: 'missing-category' }));
  });

  it.each(['Unknown', '[Fixed]', 'null'])(
    'reports invalid category %s on its line',
    (category) => {
      expect(
        validateChangesetFile({
          path,
          contents: changeset(
            `'@metamask/example': patch\n_:\n  category: ${category}`,
            'Fix an example',
          ),
          workspacePackageNames,
        }),
      ).toContainEqual(
        expect.objectContaining({ line: 4, rule: 'invalid-category' }),
      );
    },
  );

  it('only reports an invalid bump when the category uses a valid YAML alias', () => {
    const diagnostics = validateChangesetFile({
      path,
      contents: changeset(
        "'@metamask/example': invalid\n_:\n  label: &fixed Fixed\n  category: *fixed",
        'Fix an example',
      ),
      workspacePackageNames,
    });

    expect(diagnostics.map(({ rule }) => rule)).toStrictEqual([
      'invalid-bump-type',
    ]);
  });

  it('reports an invalid pull request even when a package bump is also invalid', () => {
    const diagnostics = validateChangesetFile({
      path,
      contents: changeset(
        "'@metamask/example': invalid\n_:\n  category: Fixed\n  pullRequest: '5678'",
        'Fix it',
      ),
      workspacePackageNames,
    });

    expect(diagnostics).toStrictEqual([
      expect.objectContaining({ rule: 'invalid-bump-type' }),
      expect.objectContaining({ rule: 'invalid-pull-request', line: 5 }),
    ]);
  });

  it('does not interpret malformed metadata as a package', () => {
    const diagnostics = validateChangesetFile({
      path,
      contents: changeset("'@metamask/example': patch\n_: Fixed", 'Fix it'),
      workspacePackageNames,
    });

    expect(diagnostics.map(({ rule }) => rule)).toStrictEqual([
      'changesets-parser',
      'missing-category',
    ]);
  });

  it('recovers the category when the metadata mapping is a YAML alias', () => {
    const diagnostics = validateChangesetFile({
      path,
      contents: changeset(
        "'@metamask/example': &metadata { category: Fixed }\n_: *metadata",
        'Fix it',
      ),
      workspacePackageNames,
    });

    expect(diagnostics.map(({ rule }) => rule)).toStrictEqual([
      'invalid-bump-type',
    ]);
  });

  it('reports an unresolved category alias on its original line', () => {
    const diagnostics = validateChangesetFile({
      path,
      contents: changeset(
        "'@metamask/example': patch\n_:\n  category: *missing",
        'Fix it',
      ),
      workspacePackageNames,
    });

    expect(diagnostics).toContainEqual(
      expect.objectContaining({ rule: 'invalid-category', line: 4 }),
    );
  });

  it.each(['major', 'minor', 'patch'])(
    'accepts a valid %s bump',
    (bumpType) => {
      expect(
        validateChangesetFile({
          path,
          contents: changeset(
            `'@metamask/example': ${bumpType}`,
            'Add an example',
            'Added',
          ),
          workspacePackageNames,
        }),
      ).toStrictEqual([]);
    },
  );

  it('accepts multiple package changes', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/example': minor\n'@metamask/other': patch",
          'Change both packages',
          'Changed',
        ),
        workspacePackageNames,
      }),
    ).toStrictEqual([]);
  });

  it.each(CATEGORIES)('accepts the %s category', (category) => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/example': patch",
          'Describe the change',
          category,
        ),
        workspacePackageNames,
      }),
    ).toStrictEqual([]);
  });

  it('accepts case-insensitive categories, nested bullets, continuations, and breaking text', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/example': major",
          '**BREAKING:** Change the API\n  - Remove the old API\n  More detail',
          'changed',
        ),
        workspacePackageNames,
      }),
    ).toStrictEqual([]);
  });

  it('stops after reporting content before frontmatter', () => {
    expect(
      validateChangesetFile({
        path,
        contents: [
          'Stray prose',
          '---',
          "'@metamask/example': patch",
          '---',
          '## Added',
          '- Add an example',
        ].join('\n'),
        workspacePackageNames,
      }),
    ).toStrictEqual([
      expect.objectContaining({
        path,
        line: 1,
        rule: 'missing-frontmatter',
      }),
    ]);
  });

  it('stops after reporting unclosed frontmatter', () => {
    expect(
      validateChangesetFile({
        path,
        contents:
          "---\n'@metamask/example': patch\n\n## Fixed\n\n- Fix an example",
        workspacePackageNames,
      }),
    ).toStrictEqual([
      expect.objectContaining({
        path,
        line: 1,
        rule: 'missing-frontmatter-end',
      }),
    ]);
  });

  it('reports missing package changes', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset('', 'Add an example', 'Added'),
        workspacePackageNames,
      }),
    ).toContainEqual(
      expect.objectContaining({ path, rule: 'missing-package-changes' }),
    );
  });

  it('reports a non-string package key as an unknown package', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset('1: patch', 'Add an example', 'Added'),
        workspacePackageNames,
      }),
    ).toContainEqual(
      expect.objectContaining({
        path,
        rule: 'unknown-package',
        packageName: '1',
      }),
    );
  });

  it('reports an unknown package', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/unknown': patch",
          'Add an example',
          'Added',
        ),
        workspacePackageNames,
      }),
    ).toContainEqual(
      expect.objectContaining({
        path,
        rule: 'unknown-package',
        packageName: '@metamask/unknown',
      }),
    );
  });

  it.each(['none', 'invalid'])(
    'reports the unsupported %s bump',
    (bumpType) => {
      const diagnostics = validateChangesetFile({
        path,
        contents: changeset(
          `'@metamask/example': ${bumpType}`,
          'Add an example',
          'Added',
        ),
        workspacePackageNames,
      });

      expect(diagnostics).not.toContainEqual(
        expect.objectContaining({ rule: 'changesets-parser' }),
      );
      expect(diagnostics).toContainEqual(
        expect.objectContaining({
          path,
          rule: 'invalid-bump-type',
          packageName: '@metamask/example',
          bumpType,
        }),
      );
    },
  );

  it('keeps an unrelated parser diagnostic when another package has an invalid bump', () => {
    const diagnostics = validateChangesetFile({
      path,
      contents: changeset(
        "'': patch\n'@metamask/example': invalid",
        'Add an example',
        'Added',
      ),
      workspacePackageNames,
    });

    expect(diagnostics).toContainEqual(
      expect.objectContaining({ rule: 'changesets-parser' }),
    );
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ rule: 'invalid-bump-type' }),
    );
  });

  it.each([
    ['a number', '1', '1'],
    ['a list', '[patch]', '["patch"]'],
    ['an empty string', "''", '""'],
  ])('reports %s bump without hiding its shape', (_name, yaml, bumpType) => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          `'@metamask/example': ${yaml}`,
          'Add an example',
          'Added',
        ),
        workspacePackageNames,
      }),
    ).toContainEqual(
      expect.objectContaining({
        path,
        rule: 'invalid-bump-type',
        packageName: '@metamask/example',
        bumpType,
      }),
    );
  });

  it.each([
    ['an empty body', '', 'empty-summary'],
    ['a legacy heading', '## Added\n- Add an example', 'unexpected-heading'],
    ['a heading after the entry', 'Fix it\n## Fixed', 'unexpected-heading'],
    ['a list marker before the entry', '- Fix it', 'unexpected-list-item'],
    ['another entry', 'Fix it\n1. Change it', 'unexpected-list-item'],
  ])('reports %s summary grammar', (_name, summary, rule) => {
    const diagnostic = validateChangesetFile({
      path,
      contents: changeset("'@metamask/example': patch", summary, 'Fixed'),
      workspacePackageNames,
    }).find((item) => item.rule === rule);

    expect(diagnostic).toStrictEqual(expect.objectContaining({ path, rule }));
    expect(typeof diagnostic?.hint).toBe('string');
  });

  it('converts summary-relative GrammarError lines to file lines', () => {
    expect(
      validateChangesetFile({
        path,
        contents: changeset(
          "'@metamask/example': patch",
          'First entry\n- Second entry',
          'Added',
        ),
        workspacePackageNames,
      }),
    ).toContainEqual(
      expect.objectContaining({
        path,
        line: 8,
        rule: 'unexpected-list-item',
      }),
    );
  });

  it('reports frontmatter and summary errors together', () => {
    const diagnostics = validateChangesetFile({
      path,
      contents: changeset(
        "'@metamask/example': patch\n'@metamask/broken': [",
        '- CHANGED: Old grammar',
      ),
      workspacePackageNames,
    });

    expect(diagnostics).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ path, rule: 'invalid-yaml' }),
        expect.objectContaining({ path, rule: 'unexpected-list-item' }),
      ]),
    );
  });
});

/**
 * Builds a changeset fixture with optional category metadata.
 *
 * @param frontmatter - The package bumps or raw YAML.
 * @param summary - The changeset body.
 * @param category - An optional category to add to the frontmatter.
 * @returns The complete changeset file.
 */
function changeset(
  frontmatter: string,
  summary: string,
  category?: string,
): string {
  const metadata =
    category === undefined ? '' : `\n_:\n  category: ${category}`;
  return `---\n${frontmatter}${metadata}\n---\n\n${summary}`;
}
