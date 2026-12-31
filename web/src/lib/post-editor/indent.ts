import { LIMITS } from './limits';

/** A text block's indent level as styling, shared by the editor and the timeline. */
export function indentStyle(block: unknown) {
  const level = Number((block as { indent?: unknown } | undefined)?.indent) || 0;
  return level > 0 ? { paddingLeft: `${Math.min(level, LIMITS.indent) * 1.5}rem` } : undefined;
}
