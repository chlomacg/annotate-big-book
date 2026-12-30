import type { BookJson, List, ParagraphBody, SectionJson } from '../../../books/scripts/lib/parsedText';

/** A styled piece of a word. A word can have several (e.g. italic word + plain comma). */
export type Run = { text: string; italic: boolean };

export type Word = {
  runs: Run[];
  text: string;
  page: number | null;
  endPage: number | null; // differs from `page` when a word is split across a page break
  marker?: string; // footnote symbol shown after the word; never part of a quote
};

/** A run of selectable words. `start`/`end` index into Chapter.words (inclusive). */
export type Block = { start: number; end: number };

/** What to draw, in the same order as the book's items. */
export type Layout =
  | { kind: 'title'; text: string }
  | { kind: 'paragraph'; block: Block; className: string }
  | { kind: 'list'; listStyle: List['listStyle']; items: Block[] }
  | { kind: 'centered'; lines: { block: Block; indent: number }[] }
  | { kind: 'footnote'; block: Block; symbol: string }
  | { kind: 'resentments table' | 'tombstone doggerel' };

export type Chapter = {
  id: string;
  title: string;
  words: Word[];
  layout: Layout[];
  /** Footnote words sit after this index, so body selections never swallow them. */
  bodyLength: number;
};

export type Book = { id: string; title: string; chapters: Chapter[] };
export type BookSource = { id: string; title: string; data: BookJson };

/** The page before a page break. Magnitude is the printed number; negative means roman. */
function previousPage(page: number): number | null {
  const previous = Math.sign(page) * (Math.abs(page) - 1);
  return previous === 0 ? null : previous;
}

function bodiesOf(section: SectionJson): ParagraphBody[] {
  return section.items.flatMap((item) => {
    if (item.kind === 'paragraph') return [item.body];
    if (item.kind === 'list') return item.items;
    if (item.kind === 'centered') return item.lines.map((line) => line.body);
    return [];
  });
}

/** Splits a body into words, merging fragments that have no space between them. */
function tokenize(body: ParagraphBody, startPage: number | null) {
  const words: Word[] = [];
  let page = startPage;
  let glue = false; // may the next fragment continue the previous word?

  for (const item of body) {
    if (item.kind === 'pagebreak') page = item.newPage;
    else if (item.kind === 'linebreak') glue = false;
    else if (item.kind === 'text') {
      if (item.spaceBefore) glue = false;
      for (const part of item.text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          glue = false;
          continue;
        }
        const run = { text: part, italic: item.style.italicized };
        const last = words[words.length - 1];
        if (glue && last) {
          last.runs.push(run);
          last.text += part;
          last.endPage = page;
        } else {
          words.push({ runs: [run], text: part, page, endPage: page });
        }
        glue = true;
      }
    } else if (item.kind === 'footnote reference') {
      const last = words[words.length - 1];
      if (last) last.marker = (last.marker ?? '') + item.symbol;
    }
  }
  return { words, page };
}

export function buildBook({ id, title, data }: BookSource): Book {
  let carriedPage: number | null = null;

  const chapters = data.sections.map((section): Chapter => {
    const bodies = bodiesOf(section);
    const firstBreak = bodies.flat().find((item) => item.kind === 'pagebreak');
    // Text ahead of a chapter's first page break is on the page before it.
    let page: number | null =
      (firstBreak?.kind === 'pagebreak' ? previousPage(firstBreak.newPage) : null) ?? carriedPage;

    const words: Word[] = [];
    const add = (added: Word[]): Block => {
      const start = words.length;
      words.push(...added);
      return { start, end: words.length - 1 };
    };
    const addBody = (body: ParagraphBody) => {
      const result = tokenize(body, page);
      page = result.page;
      return add(result.words);
    };

    // Body words are numbered first and footnotes after them, whatever the display order.
    // Saved quotes refer to these numbers, so don't change the order.
    const entries = section.items.map((item): Layout | (() => Layout) | null => {
      switch (item.kind) {
        case 'title':
          return { kind: 'title', text: item.text };
        case 'paragraph':
          return { kind: 'paragraph', block: addBody(item.body), className: item.className };
        case 'list':
          return { kind: 'list', listStyle: item.listStyle, items: item.items.map(addBody) };
        case 'centered':
          return { kind: 'centered', lines: item.lines.map((l) => ({ block: addBody(l.body), indent: l.indent })) };
        case 'footnote':
          return () => ({
            kind: 'footnote',
            symbol: item.symbol,
            block: add(tokenize(item.body, item.pageIndex).words),
          });
        case 'resentments table':
        case 'tombstone doggerel':
          return { kind: item.kind };
        case 'chapter':
          return null; // the reader draws nothing for it either
      }
    });
    carriedPage = page;
    const bodyLength = words.length;
    const layout = entries.flatMap((entry) => (typeof entry === 'function' ? [entry()] : entry ? [entry] : []));

    return { id: section.chapterId, title: section.title, words, layout, bodyLength };
  });

  return { id, title, chapters };
}
