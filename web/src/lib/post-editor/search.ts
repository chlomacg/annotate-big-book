import type { Book, Chapter } from './bookModel';
import type { Range } from './quote';

export type Hit = { book: Book; chapter: Chapter; range: Range };

const normalize = (text: string) =>
  text.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** "way—and" counts as two searchable terms that both point at one word. */
const terms = (text: string) => text.split(/[—–]|--/).map(normalize).filter(Boolean);

const cache = new WeakMap<Chapter, { term: string; word: number }[]>();

function indexOf(chapter: Chapter) {
  let index = cache.get(chapter);
  if (!index) {
    index = chapter.words.flatMap((w, word) => terms(w.text).map((term) => ({ term, word })));
    cache.set(chapter, index);
  }
  return index;
}

/** Case- and punctuation-insensitive phrase search; the last term may be partial. */
export function search(books: Book[], query: string, limit = 100): Hit[] {
  const wanted = query.split(/\s+/).flatMap(terms);
  if (!wanted.length || wanted.join('').length < 2) return [];
  const hits: Hit[] = [];
  for (const book of books) {
    for (const chapter of book.chapters) {
      const index = indexOf(chapter);
      for (let i = 0; i + wanted.length <= index.length; i++) {
        const found = wanted.every((term, j) =>
          j === wanted.length - 1 ? index[i + j].term.startsWith(term) : index[i + j].term === term,
        );
        if (!found) continue;
        const range: Range = [index[i].word, index[i + wanted.length - 1].word];
        // A match can't straddle body text and footnotes.
        if ((range[0] < chapter.bodyLength) !== (range[1] < chapter.bodyLength)) continue;
        hits.push({ book, chapter, range });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}
