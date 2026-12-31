export type ReaderHit = {
  chapter: string;
  page: number | null;
  before: string;
  match: string;
  after: string;
  range: Range;
};

const normalize = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

type Term = { term: string; start: number; end: number };
type Block = { chapter: string; page: number | null; text: string; nodes: [Text, number][]; terms: Term[] };

/** Reads the book as it's drawn on screen, leaving out the page numbers. */
export function indexReader(content: HTMLElement, titles: { id: string; title: string }[]): Block[] {
  let page: number | null = null;
  return titles.flatMap(({ id, title }) =>
    [...(content.querySelector(`#${CSS.escape(id)}`)?.querySelectorAll('[data-global-index]') ?? [])].map((block) => {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (node) =>
        node instanceof HTMLElement && node.dataset.page !== undefined
          ? NodeFilter.FILTER_SKIP
          : NodeFilter.FILTER_ACCEPT,
      );
      const nodes: [Text, number][] = [];
      let text = '';
      let startPage: number | null = null;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const mark = (node as HTMLElement).dataset?.page;
        if (mark !== undefined) {
          page = Number(mark);
          startPage ??= text.trim() ? null : page;
        } else if (node instanceof Text && !node.parentElement?.closest('[data-page]')) {
          nodes.push([node, text.length]);
          text += node.data;
        }
      }
      const terms = [...text.matchAll(/[^\s—–]+/g)]
        .map((m) => ({ term: normalize(m[0]), start: m.index, end: m.index + m[0].length }))
        .filter((t) => t.term);
      return { chapter: title, page: startPage ?? page, text, nodes, terms };
    }),
  );
}

/** Case- and punctuation-insensitive phrase search; the last word may be partial. */
export function searchReader(blocks: Block[], query: string, limit = 100): ReaderHit[] {
  const wanted = query
    .split(/[\s—–]+/)
    .map(normalize)
    .filter(Boolean);
  if (wanted.join('').length < 2) return [];
  const hits: ReaderHit[] = [];
  for (const { chapter, page, text, nodes, terms } of blocks) {
    for (let i = 0; i + wanted.length <= terms.length; i++) {
      const found = wanted.every((word, j) =>
        j === wanted.length - 1 ? terms[i + j].term.startsWith(word) : terms[i + j].term === word,
      );
      if (!found) continue;
      const start = terms[i].start;
      const end = terms[i + wanted.length - 1].end;
      const at = (position: number) => nodes.filter(([, from]) => from <= position).pop()!;
      const range = document.createRange();
      const [first, firstFrom] = at(start);
      const [last, lastFrom] = at(end - 1);
      range.setStart(first, start - firstFrom);
      range.setEnd(last, end - lastFrom);
      hits.push({
        chapter,
        page,
        before: text.slice(Math.max(0, start - 40), start),
        match: text.slice(start, end),
        after: text.slice(end, end + 50),
        range,
      });
      if (hits.length >= limit) return hits;
    }
  }
  return hits;
}
