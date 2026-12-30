import type { Book, Chapter, Run } from './bookModel';
import { formatPages } from './pages';

/** Inclusive word indices within a chapter. */
export type Range = [number, number];

/** Sorts, clamps and merges overlapping or touching ranges. */
export function normalizeRanges(ranges: Range[], chapter: Chapter): Range[] {
  const max = chapter.words.length - 1;
  const split = ranges.flatMap(([a, b]): Range[] => {
    const start = Math.max(0, Math.min(a, b));
    const end = Math.min(max, Math.max(a, b));
    if (start > end) return [];
    // Never run from body text into footnotes.
    const edge = chapter.bodyLength;
    return start < edge && end >= edge ? [[start, edge - 1], [edge, end]] : [[start, end]];
  });
  split.sort((x, y) => x[0] - y[0]);
  const merged: Range[] = [];
  for (const [start, end] of split) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1] + 1 && start !== chapter.bodyLength) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

export const addRange = (ranges: Range[], range: Range, chapter: Chapter) =>
  normalizeRanges([...ranges, range], chapter);

export const serializeRanges = (ranges: Range[]) => ranges.map((r) => r.join('-')).join(',');

export function parseRanges(value: string): Range[] {
  return value.split(',').flatMap((part): Range[] => {
    const match = /^(\d+)-(\d+)$/.exec(part);
    return match ? [[Number(match[1]), Number(match[2])]] : [];
  });
}

export type Quote = { runs: Run[]; text: string; pageLabel: string; citation: string };

/** Builds the condensed quote. Text only ever comes from the book itself. */
export function condense(book: Book, chapter: Chapter, ranges: Range[]): Quote {
  const runs: Run[] = [];
  const pages: number[] = [];
  // Only start a new run where the styling actually changes.
  const push = ({ text, italic }: Run) => {
    const last = runs[runs.length - 1];
    if (last?.italic === italic) last.text += text;
    else runs.push({ text, italic });
  };
  normalizeRanges(ranges, chapter).forEach(([start, end], i) => {
    if (i > 0) push({ text: ' … ', italic: false });
    for (let w = start; w <= end; w++) {
      const word = chapter.words[w];
      // A space between two italic words stays italic.
      if (w > start) push({ text: ' ', italic: chapter.words[w - 1].runs.at(-1)!.italic && word.runs[0].italic });
      word.runs.forEach(push);
      for (const page of [word.page, word.endPage]) if (page !== null) pages.push(page);
    }
  });
  // Footnotes are stored last, so restore reading order (roman pages first).
  pages.sort((a, b) => Number(a >= 0) - Number(b >= 0) || Math.abs(a) - Math.abs(b));
  const pageLabel = formatPages(pages);
  return {
    runs,
    text: runs.map((r) => r.text).join(''),
    pageLabel,
    citation: [book.title, chapter.title, pageLabel].filter(Boolean).join(', '),
  };
}
