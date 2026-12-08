import { describe, expect, it } from 'vitest';

import { getPackageRenameOption } from './package-rename.js';

describe('package-rename', () => {
  describe('getPackageRenameOption', () => {
    it.each([
      [
        'flags followed by their values',
        '../../scripts/update-changelog.sh @consensys/foo --version-before-package-rename 1.2.3 --tag-prefix-before-package-rename @metamask/foo@',
      ],
      [
        'flags joined to their values with "="',
        '../../scripts/update-changelog.sh @consensys/foo --version-before-package-rename=1.2.3 --tag-prefix-before-package-rename=@metamask/foo@',
      ],
      [
        'camel-cased flags',
        'auto-changelog update --versionBeforePackageRename 1.2.3 --tagPrefixBeforePackageRename @metamask/foo@',
      ],
      [
        'quoted values',
        `auto-changelog update --version-before-package-rename '1.2.3' --tag-prefix-before-package-rename "@metamask/foo@"`,
      ],
    ])(
      'reads the version and tag prefix before the rename from %s',
      (_description, script) => {
        expect(
          getPackageRenameOption({ scripts: { 'changelog:update': script } }),
        ).toStrictEqual({
          packageRename: {
            versionBeforeRename: '1.2.3',
            tagPrefixBeforeRename: '@metamask/foo@',
          },
        });
      },
    );

    it.each([
      ['the manifest has no scripts', {}],
      ['scripts is not an object', { scripts: 'oops' }],
      ['there is no changelog:update script', { scripts: {} }],
      [
        'the changelog:update script is not a string',
        { scripts: { 'changelog:update': 42 } },
      ],
      [
        'the script passes neither flag',
        { scripts: { 'changelog:update': 'auto-changelog update' } },
      ],
      [
        'the script passes only the version',
        {
          scripts: {
            'changelog:update':
              'auto-changelog update --version-before-package-rename 1.2.3',
          },
        },
      ],
      [
        'the script passes only the tag prefix',
        {
          scripts: {
            'changelog:update':
              'auto-changelog update --tag-prefix-before-package-rename @metamask/foo@',
          },
        },
      ],
      [
        'the version is not valid SemVer',
        {
          scripts: {
            'changelog:update':
              'auto-changelog update --version-before-package-rename latest --tag-prefix-before-package-rename @metamask/foo@',
          },
        },
      ],
      [
        'a flag has no value',
        {
          scripts: {
            'changelog:update':
              'auto-changelog update --version-before-package-rename --tag-prefix-before-package-rename @metamask/foo@',
          },
        },
      ],
      [
        'a flag has an empty value',
        {
          scripts: {
            'changelog:update':
              'auto-changelog update --version-before-package-rename 1.2.3 --tag-prefix-before-package-rename=',
          },
        },
      ],
    ])('returns no option if %s', (_description, manifest) => {
      expect(getPackageRenameOption(manifest)).toStrictEqual({});
    });
  });
});
