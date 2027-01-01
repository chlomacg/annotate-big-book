import type { Editor, EditorSelection, PortableTextBlock } from '@portabletext/editor';
import { findLinks } from './link';
import { LINK_TYPE } from './post';

type TextBlock = {
  _key: string;
  children: { _key: string; text?: string; marks?: string[] }[];
  markDefs?: { _key: string; _type: string; href?: unknown }[];
};
type Run = { start: number; end: number; key: string; href: unknown };

const textBlocks = (value: PortableTextBlock[]) =>
  value.filter((block) => block._type === 'block') as unknown as TextBlock[];
const textOf = (block: TextBlock) => block.children.map((child) => child.text ?? '').join('');

/** The links in a block, as offsets into its text. */
function linkRuns(block: TextBlock): Run[] {
  const runs: Run[] = [];
  let offset = 0;
  for (const { text = '', marks } of block.children) {
    const start = offset;
    offset += text.length;
    const link = block.markDefs?.find((def) => def._type === LINK_TYPE && marks?.includes(def._key));
    if (!link || !text) continue;
    const last = runs.at(-1);
    if (last?.key === link._key && last.end === start) last.end = offset;
    else runs.push({ start, end: offset, key: link._key, href: link.href });
  }
  return runs;
}

/** Turns offsets into a block's text into an editor selection. */
export function rangeInBlock(block: TextBlock, start: number, end: number): EditorSelection {
  let offset = 0;
  let anchor, focus;
  for (const child of block.children) {
    const childEnd = offset + (child.text ?? '').length;
    const path = [{ _key: block._key }, 'children', { _key: child._key }];
    if (!anchor && start < childEnd) anchor = { path, offset: start - offset };
    if (!focus && end <= childEnd) focus = { path, offset: end - offset };
    offset = childEnd;
  }
  return anchor && focus ? { anchor, focus } : null;
}

/** Where the cursor is, as an offset into the text of its block. */
export function cursorInBlock(block: TextBlock, selection: EditorSelection): number | null {
  const [blockSegment, , childSegment] = (selection?.focus.path ?? []) as { _key?: string }[];
  if (!selection || blockSegment?._key !== block._key) return null;
  let offset = 0;
  for (const child of block.children) {
    if (child._key === childSegment?._key) return offset + selection.focus.offset;
    offset += (child.text ?? '').length;
  }
  return null;
}

/** Each editor's content when its addresses were last linked. */
const lastChecked = new WeakMap<Editor, PortableTextBlock[]>();

/**
 * Links the web addresses written since the last call, and updates links whose address was edited.
 * Links with their own text are left alone, and so are addresses someone took the link off.
 *
 * With `typing`, it waits while the cursor is on an address that needs a change.
 */
export function autoLink(editor: Editor, { typing }: { typing: boolean }) {
  const { value, selection } = editor.getSnapshot().context;
  const before = lastChecked.get(editor);
  if (!before) lastChecked.set(editor, value);
  if (!before || before === value) return;

  const unchanged = new Set(before);
  const current = new Set(value);
  const oldBlocks = textBlocks(before.filter((block) => !current.has(block)));
  const newBlocks = textBlocks(value.filter((block) => !unchanged.has(block)));

  // What was there before: how often each address was written, and which links just showed their own address.
  const written = new Map<string, number>();
  const oldKeys = new Set<string>();
  const autoKeys = new Set<string>();
  const autoHrefs = new Set<unknown>();
  for (const block of oldBlocks) {
    const found = findLinks(textOf(block));
    for (const { text } of found) written.set(text, (written.get(text) ?? 0) + 1);
    for (const run of linkRuns(block)) {
      oldKeys.add(run.key);
      if (!found.some((f) => f.start === run.start && f.end === run.end && f.href === run.href)) continue;
      autoKeys.add(run.key);
      autoHrefs.add(run.href);
    }
  }

  const blocks = newBlocks.map((block) => {
    const text = textOf(block);
    return { block, text, found: findLinks(text), runs: linkRuns(block) };
  });
  // Only as many copies of an address are new as there are more of them than before.
  const added = new Map<string, number>();
  for (const { found } of blocks) for (const { text } of found) added.set(text, (added.get(text) ?? 0) + 1);
  for (const [text, count] of added) added.set(text, count - (written.get(text) ?? 0));

  const changes: { key: string; start: number; end: number; href?: string }[] = [];
  for (const { block, text, found, runs } of blocks) {
    const cursor = typing ? cursorInBlock(block, selection) : null;
    const cursorIn = (start: number, end: number) => cursor !== null && cursor >= start && cursor <= end;

    const stale = runs.filter(
      (run) =>
        // Splitting a paragraph can give a link a new key.
        (autoKeys.has(run.key) || (!oldKeys.has(run.key) && autoHrefs.has(run.href))) &&
        !found.some((f) => f.start === run.start && f.end === run.end && f.href === run.href),
    );
    for (const { start, end } of stale) {
      // The word around it may still be being typed.
      const wordStart = start - text.slice(0, start).match(/\S*$/)![0].length;
      const wordEnd = end + text.slice(end).match(/^\S*/)![0].length;
      if (cursorIn(wordStart, wordEnd)) return;
      changes.push({ key: block._key, start, end });
    }

    for (const { start, end, text: address, href } of found) {
      const overlaps = (run: Run) => run.start < end && run.end > start;
      if (runs.some((run) => overlaps(run) && !stale.includes(run))) continue;
      const left = added.get(address) ?? 0;
      if (left <= 0 && !stale.some(overlaps)) continue;
      if (cursorIn(start, end)) return;
      added.set(address, left - 1);
      changes.push({ key: block._key, start, end, href });
    }
  }

  for (const { key, start, end, href } of changes) {
    // Look the block up each time: linking splits and joins its pieces, but never moves its text.
    const block = textBlocks(editor.getSnapshot().context.value).find((b) => b._key === key);
    const at = block && rangeInBlock(block, start, end);
    if (!at) continue;
    if (href) editor.send({ type: 'annotation.add', annotation: { name: LINK_TYPE, value: { href } }, at });
    else editor.send({ type: 'annotation.remove', annotation: { name: LINK_TYPE }, at });
  }
  lastChecked.set(editor, editor.getSnapshot().context.value);
}
