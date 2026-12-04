import { isPlainObject } from '@metamask/utils';

import { isValidSemver } from '../utils/semver.js';
import type { UnvalidatedPackageManifest } from './package-manifest.js';

/**
 * The version and tag prefix of a package before it was renamed, in the shape
 * that `@metamask/auto-changelog` takes as `packageRename`.
 */
export type PackageRename = {
  versionBeforeRename: string;
  tagPrefixBeforeRename: string;
};

const VERSION_BEFORE_RENAME_FLAGS = [
  '--version-before-package-rename',
  '--versionBeforePackageRename',
];

const TAG_PREFIX_BEFORE_RENAME_FLAGS = [
  '--tag-prefix-before-package-rename',
  '--tagPrefixBeforePackageRename',
];

/**
 * Reads the package rename options that a package passes to
 * `@metamask/auto-changelog` in its `changelog:update` script, so that
 * changelogs rewritten by this tool keep the tags from before the rename.
 *
 * @param manifest - The unvalidated manifest of the package.
 * @returns An object to spread into the options of `parseChangelog` or
 * `updateChangelog`. It is empty unless the script passes both
 * `--version-before-package-rename` (a valid version) and
 * `--tag-prefix-before-package-rename`.
 */
export function getPackageRenameOption(manifest: UnvalidatedPackageManifest): {
  packageRename?: PackageRename;
} {
  const { scripts } = manifest;
  if (!isPlainObject(scripts)) {
    return {};
  }

  const script = scripts['changelog:update'];
  if (typeof script !== 'string') {
    return {};
  }

  const args = script
    .trim()
    .split(/\s+/u)
    .map((arg) => arg.replace(/^(['"])(.*)\1$/u, '$2'));
  const versionBeforeRename = getFlagValue(args, VERSION_BEFORE_RENAME_FLAGS);
  const tagPrefixBeforeRename = getFlagValue(
    args,
    TAG_PREFIX_BEFORE_RENAME_FLAGS,
  );

  if (
    versionBeforeRename === undefined ||
    !isValidSemver(versionBeforeRename) ||
    tagPrefixBeforeRename === undefined
  ) {
    return {};
  }

  return { packageRename: { versionBeforeRename, tagPrefixBeforeRename } };
}

/**
 * Finds the value of a flag given as `--flag value` or `--flag=value`.
 *
 * @param args - The arguments of a command.
 * @param flagNames - The names under which the flag may be given.
 * @returns The value of the flag, or `undefined` if it is absent or has no
 * value.
 */
function getFlagValue(args: string[], flagNames: string[]): string | undefined {
  for (const [index, arg] of args.entries()) {
    const separatorIndex = arg.indexOf('=');
    const name = separatorIndex === -1 ? arg : arg.slice(0, separatorIndex);
    if (flagNames.includes(name)) {
      const value =
        separatorIndex === -1 ? args[index + 1] : arg.slice(separatorIndex + 1);
      return value && !value.startsWith('-') ? value : undefined;
    }
  }

  return undefined;
}
