import { parseChangesetFile as parseWithChangesets } from '@changesets/parse';
import type { Changeset } from '@changesets/types';
import { isAlias, isMap, isScalar, parseDocument } from 'yaml';
import type { Document, Scalar, YAMLMap } from 'yaml';

import type { LintDiagnostic } from './diagnostics.js';

export type PackageChange = {
  packageName: string;
  bumpType: unknown;
};

export type RecoveredChangesetFile = {
  packageChanges: PackageChange[];
  category?: RecoveredMetadataField;
  pullRequest?: RecoveredMetadataField;
  summary: string;
  summaryStartLine: number;
  diagnostics: Omit<LintDiagnostic, 'path'>[];
  compatibleWithChangesetsParser: boolean;
};

/** A frontmatter field and the line to use for its diagnostics. */
type RecoveredMetadataField = { value: unknown; line: number };

const FRONTMATTER_DELIMITER = '---';

/**
 * Checks whether a line is a frontmatter delimiter.
 *
 * @param line - The line to check.
 * @returns Whether the line is a frontmatter delimiter.
 */
function isFrontmatterDelimiter(line: string): boolean {
  return line.trim() === FRONTMATTER_DELIMITER;
}

/**
 * Gets the 1-based line number at a source offset.
 *
 * @param source - The source text.
 * @param offset - The zero-based character offset.
 * @returns The 1-based line number.
 */
function getLineNumber(source: string, offset: number): number {
  return source.slice(0, offset).split(/\r?\n/u).length;
}

/**
 * Reads metadata with the installed Changesets parser or captures its error.
 *
 * @param contents - The complete Changeset file contents.
 * @returns The parsed Changeset or a diagnostic message.
 */
function readWithChangesets(
  contents: string,
): { changeset: Changeset } | { error: string } {
  try {
    return { changeset: parseWithChangesets(contents) };
  } catch (error) {
    return { error: String(error).replace(/^Error: /u, '') };
  }
}

/**
 * Converts a YAML parser error to a lint diagnostic.
 *
 * @param source - The parsed YAML source.
 * @param sourceStartLine - The source's 1-based starting line in the file.
 * @param error - The YAML parser error.
 * @returns The lint diagnostic.
 */
function yamlDiagnostic(
  source: string,
  sourceStartLine: number,
  error: { message: string; pos: readonly [number, number] },
): Omit<LintDiagnostic, 'path'> {
  return {
    line: getLineNumber(source, error.pos[0]) + sourceStartLine - 1,
    rule: 'invalid-yaml',
    message: error.message,
    hint: 'Fix the YAML between the frontmatter delimiters.',
  };
}

/**
 * Parses a Changeset file while recovering enough structure to report multiple
 * diagnostics from malformed input.
 *
 * @param contents - The complete Changeset file contents.
 * @returns The recovered file structure and parser diagnostics.
 */
export function parseChangesetFile(contents: string): RecoveredChangesetFile {
  const parsed = readWithChangesets(contents);
  const compatibleWithChangesetsParser = 'changeset' in parsed;
  const lines = contents.split(/\r?\n/u);
  const firstContentLineIndex = lines.findIndex((line) => line.trim() !== '');

  if (
    firstContentLineIndex === -1 ||
    !isFrontmatterDelimiter(lines[firstContentLineIndex])
  ) {
    return {
      packageChanges: [],
      summary: contents.trim(),
      summaryStartLine: Math.max(firstContentLineIndex + 1, 1),
      diagnostics: [
        {
          line: Math.max(firstContentLineIndex + 1, 1),
          rule: 'missing-frontmatter',
          message: 'The Changeset file must start with YAML frontmatter.',
          hint: 'Start the file with a `---` frontmatter delimiter.',
        },
      ],
      compatibleWithChangesetsParser,
    };
  }

  const closingDelimiterLineIndex = lines.findIndex(
    (line, index) =>
      index > firstContentLineIndex && isFrontmatterDelimiter(line),
  );
  if (closingDelimiterLineIndex === -1) {
    return {
      packageChanges: [],
      summary: '',
      summaryStartLine: lines.length + 1,
      diagnostics: [
        {
          line: firstContentLineIndex + 1,
          rule: 'missing-frontmatter-end',
          message: 'The Changeset frontmatter is not closed.',
          hint: 'Add a closing `---` frontmatter delimiter.',
        },
      ],
      compatibleWithChangesetsParser,
    };
  }

  const frontmatter = lines
    .slice(firstContentLineIndex + 1, closingDelimiterLineIndex)
    .join('\n');
  const summaryLines = lines.slice(closingDelimiterLineIndex + 1);
  const firstSummaryContentLineIndex = summaryLines.findIndex(
    (line) => line.trim() !== '',
  );
  const summaryStartLine =
    closingDelimiterLineIndex + 2 + Math.max(firstSummaryContentLineIndex, 0);
  const summary = summaryLines
    .slice(Math.max(firstSummaryContentLineIndex, 0))
    .join('\n')
    .trimEnd();
  const document = parseDocument(frontmatter, {
    prettyErrors: false,
  });
  const diagnostics = document.errors.map((error) =>
    yamlDiagnostic(frontmatter, firstContentLineIndex + 2, error),
  );
  const packageChanges: PackageChange[] = [];
  let category: RecoveredChangesetFile['category'];
  let pullRequest: RecoveredChangesetFile['pullRequest'];

  if (document.contents !== null) {
    if (isMap(document.contents)) {
      for (const pair of document.contents.items) {
        if (isScalar(pair.key) && pair.key.value === '_') {
          const metadata = isAlias(pair.value)
            ? pair.value.resolve(document)
            : pair.value;
          const metadataMap = isMap(metadata) ? metadata : undefined;
          const categoryField = recoverMetadataField(
            document,
            metadataMap,
            'category',
          );
          const pullRequestField = recoverMetadataField(
            document,
            metadataMap,
            'pullRequest',
          );
          const metadataValues =
            'changeset' in parsed ? parsed.changeset.metadata : undefined;
          const hasParsed = 'changeset' in parsed;
          category = {
            value: hasParsed ? metadataValues?.category : categoryField?.value,
            line:
              getLineNumber(
                frontmatter,
                categoryField?.offset ?? getScalarOffset(pair.key),
              ) +
              firstContentLineIndex +
              1,
          };
          const pullRequestValue = hasParsed
            ? metadataValues?.pullRequest
            : pullRequestField?.value;
          if (pullRequestValue !== undefined) {
            pullRequest = {
              value: pullRequestValue,
              line:
                getLineNumber(
                  frontmatter,
                  pullRequestField?.offset ?? getScalarOffset(pair.key),
                ) +
                firstContentLineIndex +
                1,
            };
          }
          continue;
        }
        const packageName =
          isScalar(pair.key) && typeof pair.key.value === 'string'
            ? pair.key.value
            : String(pair.key?.toJSON());
        packageChanges.push({
          packageName,
          bumpType: pair.value?.toJSON() ?? null,
        });
      }
    } else {
      diagnostics.push({
        line: firstContentLineIndex + 2,
        rule: 'invalid-frontmatter',
        message: 'The Changeset frontmatter must be a mapping.',
        hint: 'Add package bump types and put metadata under `_`.',
      });
    }
  }

  if (diagnostics.length === 0 && 'error' in parsed) {
    diagnostics.push({
      rule: 'changesets-parser',
      message: parsed.error,
      hint: 'Use frontmatter accepted by the installed Changesets parser.',
    });
  }

  return {
    packageChanges,
    ...(category === undefined ? {} : { category }),
    ...(pullRequest === undefined ? {} : { pullRequest }),
    summary,
    summaryStartLine,
    diagnostics,
    compatibleWithChangesetsParser,
  };
}

/**
 * Recovers a field from the YAML syntax tree when another field failed to parse.
 *
 * @param document - The YAML document used to resolve aliases.
 * @param metadata - The metadata mapping, if present.
 * @param name - The field to read.
 * @returns The recovered value and its offset, if the field is present.
 */
function recoverMetadataField(
  document: Document,
  metadata: YAMLMap | undefined,
  name: string,
): { value: unknown; offset: number } | undefined {
  for (const { key, value } of metadata?.items ?? []) {
    if (isScalar(key) && key.value === name) {
      const node = isAlias(value) ? (value.resolve(document) ?? value) : value;
      return {
        value: isScalar(node) ? node.value : node,
        offset: getScalarOffset(key),
      };
    }
  }
  return undefined;
}

/**
 * Gets the start offset of a YAML key.
 *
 * @param key - The parsed scalar key.
 * @returns The offset in the frontmatter.
 */
function getScalarOffset(key: Scalar): number {
  return (
    key.range?.[0] ??
    /* istanbul ignore next -- Parsed scalar keys have source ranges. */
    0
  );
}
