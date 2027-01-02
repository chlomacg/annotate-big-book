import type { PortableTextBlock } from '@portabletext/editor';

/** Each kind of list, with what starts one and its `list-style-type`. The `-paren` styles are in index.css. */
const LISTS = {
  // The editor also gives this name to numbered lists in pasted text.
  number: { marker: '1.', style: 'decimal' },
  'number-paren': { marker: '1)', style: 'decimal-paren' },
  alpha: { marker: 'a.', style: 'lower-alpha' },
  'alpha-paren': { marker: 'a)', style: 'lower-alpha-paren' },
  roman: { marker: 'i.', style: 'lower-roman' },
  'roman-paren': { marker: 'i)', style: 'lower-roman-paren' },
};

export const LIST_NAMES = Object.keys(LISTS);

/** How far each level of a list is moved in, which is also the room for its numbers. */
export const LIST_TAB = 2; // rem

/** The list that typing `marker` and a space starts. */
export const listStartedBy = (marker: string) =>
  Object.entries(LISTS).find(([, list]) => list.marker === marker)?.[0];

export const listStyleType = (name: unknown) => LISTS[name as keyof typeof LISTS]?.style ?? 'decimal';

type ListBlock = { _key: string; listItem?: string; level?: number };

/** An item's number in its list. Deeper lists inside the list don't interrupt it; anything else does. */
export function listNumber(value: PortableTextBlock[], key: string) {
  const blocks = value as unknown as ListBlock[];
  const index = blocks.findIndex((block) => block._key === key);
  if (index === -1) return 1;
  const { listItem, level = 1 } = blocks[index];
  let number = 1;
  for (let i = index - 1; i >= 0; i--) {
    const before = blocks[i];
    const beforeLevel = before.level ?? 1;
    if (!before.listItem || beforeLevel < level) break;
    if (beforeLevel > level) continue;
    if (before.listItem !== listItem) break;
    number++;
  }
  return number;
}
