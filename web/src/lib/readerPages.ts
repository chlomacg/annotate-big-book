import { books } from './post-editor/books';
import { formatPage } from './post-editor/pages';
import type { BookJson, ParagraphBody, SectionJson } from '../../books/scripts/lib/parsedText';

/**
 * Pages that start partway through a word ("finan|cial"). At every other break without a space,
 * the book data has simply lost the space between two words.
 */
const SPLITS_A_WORD = new Set([
  -12, -27, 3, 19, 25, 35, 49, 51, 53, 57, 59, 66, 69, 93, 100, 103, 115, 116, 145, 152, 154, 160, 164, 172, 206, 208,
  212, 226, 268, 291, 293, 322, 332, 336, 362, 366, 372, 409, 415, 427, 443, 445, 447, 493, 525, 529, 533, 543,
]);

/**
 * Prepares a paragraph for showing page numbers where the quote picker shows them: before the
 * first whole word of a page. This changes only what's drawn, never the words quotes refer to.
 */
function markPages(body: ParagraphBody): ParagraphBody {
  const out: ParagraphBody = [];
  let held: ParagraphBody[number] | null = null; // a break waiting for its split word to finish
  let needsSpace = false;

  body.forEach((item, i) => {
    if (item.kind === 'pagebreak') {
      const before = body
        .slice(0, i)
        .filter((x) => x.kind === 'text')
        .pop();
      const after = body.slice(i + 1).find((x) => x.kind === 'text');
      const unspaced = before && after && !/\s$/.test(before.text) && !after.spaceBefore && !/^\s/.test(after.text);
      if (unspaced && SPLITS_A_WORD.has(item.newPage)) held = item;
      else {
        out.push(item);
        needsSpace = !!unspaced;
      }
    } else if (item.kind !== 'text') {
      out.push(item);
    } else if (held) {
      const end = item.text.search(/\s/);
      if (end === -1) out.push(item, held);
      else {
        out.push({ ...item, text: item.text.slice(0, end) }, held);
        out.push({ ...item, spaceBefore: '', text: item.text.slice(end) });
      }
      held = null;
    } else {
      out.push(needsSpace ? { ...item, spaceBefore: ' ' } : item);
      needsSpace = false;
    }
  });
  if (held) out.push(held);
  return out;
}

export function withPageMarks(data: BookJson): BookJson {
  const chapters = books[0].chapters;
  return {
    ...data,
    sections: data.sections.map((section, i): SectionJson => {
      // A chapter that doesn't open on a page break still says which page it starts on.
      let startPage = chapters[i].words[0]?.page ?? null;
      const mark = (body: ParagraphBody): ParagraphBody => {
        const marked = markPages(body);
        if (startPage !== null && marked[0]?.kind !== 'pagebreak') {
          marked.unshift({ kind: 'pagebreak', newPage: startPage });
        }
        startPage = null;
        return marked;
      };
      return {
        ...section,
        items: section.items.map((item) => {
          switch (item.kind) {
            case 'paragraph':
              return { ...item, body: mark(item.body) };
            case 'list':
              return { ...item, items: item.items.map(mark) };
            case 'centered':
              return { ...item, lines: item.lines.map((line) => ({ ...line, body: mark(line.body) })) };
            case 'footnote':
              return { ...item, body: item.body.filter((x) => x.kind !== 'pagebreak') };
            default:
              return item;
          }
        }),
      };
    }),
  };
}

/** Reads "45", "p. 45" or a roman numeral like "xi" (stored as a negative number). */
export function parsePage(input: string): number | null {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/^p(age|\.)?\s*/, '');
  if (/^\d+$/.test(text)) return Number(text) || null;
  for (let n = 1; n < 100; n++) if (formatPage(-n) === text) return -n;
  return null;
}
