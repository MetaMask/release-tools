import type { NewChangesetWithCommit } from '@changesets/types';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Scalar, stringify } from 'yaml';

export type RestoreOptions = {
  changesetDir: string;
  changesets: readonly NewChangesetWithCommit[];
  releasedPackageNames: readonly string[];
};

/**
 * Restores changeset files for packages that remain unreleased after a partial release.
 *
 * Fully consumed changesets are left untouched because the release process has
 * already removed them. Residual changesets are written with their original
 * summaries and metadata alongside the remaining releases.
 *
 * @param options - The changeset directory and release selection.
 * @param options.changesetDir - The changeset directory.
 * @param options.changesets - The original parsed changesets.
 * @param options.releasedPackageNames - Packages consumed by the release.
 * @returns A promise that resolves after residual files are written.
 */
export async function restoreResidualChangesets({
  changesetDir,
  changesets,
  releasedPackageNames,
}: RestoreOptions): Promise<void> {
  const released = new Set(releasedPackageNames);
  const residualChangesets = changesets.flatMap((changeset) => {
    const residualReleases = changeset.releases.filter(
      ({ name }) => !released.has(name),
    );

    return residualReleases.length > 0 &&
      residualReleases.length < changeset.releases.length
      ? [
          {
            ...changeset,
            releases: residualReleases.map((release) => ({ ...release })),
          },
        ]
      : [];
  });

  await Promise.all(
    residualChangesets.map(async (changeset) => {
      const frontmatter = [
        ...changeset.releases.map(
          ({ name, type }) => `${JSON.stringify(name)}: ${type}`,
        ),
        ...(changeset.metadata === undefined
          ? []
          : [serializeMetadata(changeset.metadata)]),
      ].join('\n');
      await writeFile(
        join(changesetDir, `${changeset.id}.md`),
        `---\n${frontmatter}\n---\n${changeset.summary}`,
      );
    }),
  );
}

/**
 * Writes metadata without introducing lines that Changesets reads as delimiters.
 *
 * @param metadata - The data read from the reserved `_` key.
 * @returns The YAML block to append to the release list.
 */
function serializeMetadata(
  metadata: NonNullable<NewChangesetWithCommit['metadata']>,
): string {
  return stringify(
    { _: metadata },
    (_key: string, value: unknown) => {
      if (!(value instanceof Date)) {
        return value;
      }

      // YAML 1.2 reads a timestamp as text unless it has an explicit tag.
      const timestamp = new Scalar(value);
      timestamp.tag = 'tag:yaml.org,2002:timestamp';
      return timestamp;
    },
    {
      blockQuote: false,
      lineWidth: 0,
      version: '1.2',
      customTags: ['binary', 'omap', 'set', 'timestamp'],
    },
  ).trimEnd();
}
