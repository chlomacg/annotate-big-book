import { LIMITS } from './limits';

const TAB = 1.5; // rem

/**
 * A text block's indent level as styling, shared by the editor and the timeline.
 * The first level indents only the first line, like a paragraph in a book; each one after moves the whole block in.
 */
export function indentStyle(block: unknown) {
  const level = Math.min(Number((block as { indent?: unknown } | undefined)?.indent) || 0, LIMITS.indent);
  return level > 0 ? { paddingLeft: `${(level - 1) * TAB}rem`, textIndent: `${TAB}rem` } : undefined;
}
