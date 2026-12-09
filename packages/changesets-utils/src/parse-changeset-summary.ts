import { GrammarError } from './grammar-error.js';

const FENCE_OPENING_PATTERN = /^( {0,3})(`{3,}(?=[^`]*$)|~{3,})/u;
const FENCE_CLOSING_PATTERN = /^ {0,3}(`{3,}|~{3,})[ \t]*$/u;

/**
 * Prepares a Markdown summary for rendering as a single changelog entry.
 * The changelog formatter adds the outer marker when it renders the entry.
 *
 * @param summary - The Markdown summary to parse.
 * @returns The entry description with continuation lines indented for a list.
 * @throws {GrammarError} If the summary is empty.
 */
export function parseChangesetSummary(summary: string): string {
  const lines = summary.trimEnd().split(/\r?\n/u);
  const firstLineIndex = lines.findIndex((line) => line.trim() !== '');
  if (firstLineIndex === -1) {
    throw new GrammarError(
      'The changeset summary is empty.',
      1,
      'empty-summary',
      'Add a description of the change.',
    );
  }

  const firstLine = lines[firstLineIndex].trimStart();
  const entryLines = [firstLine, ...lines.slice(firstLineIndex + 1)];
  const description: string[] = [];
  let fence: { marker: string; padding: string } | undefined;
  for (const [index, line] of entryLines.entries()) {
    if (fence !== undefined) {
      description.push(line === '' ? line : `${fence.padding}${line}`);
      const closing = line.match(FENCE_CLOSING_PATTERN);
      if (closing?.[1].startsWith(fence.marker)) {
        fence = undefined;
      }
      continue;
    }

    if (index > 0) {
      const opening = line.match(FENCE_OPENING_PATTERN);
      if (opening) {
        // Move the entire block together so indent-sensitive code stays valid.
        const [, indent, marker] = opening;
        const padding = ' '.repeat(Math.max(0, 2 - indent.length));
        fence = { marker, padding };
        description.push(`${padding}${line}`);
        continue;
      }
    }

    // The outer bullet needs at least two spaces of indentation for detail.
    const shouldKeepIndent =
      index === 0 || /^\s*$/u.test(line) || /^(?: {2}|\t)/u.test(line);
    description.push(shouldKeepIndent ? line : `  ${line}`);
  }

  return description.join('\n');
}
