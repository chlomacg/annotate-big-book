/**
 * Server-side check for submitted posts. No React or browser code, so it runs anywhere.
 *
 * It never copies client data wholesale: the returned post is rebuilt field by field,
 * and the text and citations of book quotes come from the server's own copy of the books.
 * Custom quotes are the author's own typing, so they're only checked for size.
 */
import type { Book } from './bookModel';
import { LIMITS } from './limits';
import { parseLink } from './link';
import { LIST_NAMES } from './list';
import { CUSTOM_QUOTE_TYPE, LINK_TYPE, QUOTE_TYPE } from './post';
import { condense, normalizeRanges, parseRanges, serializeRanges } from './quote';

export type VerifiedSpan = { _type: 'span'; _key: string; text: string; marks: string[] };
export type VerifiedLink = { _type: typeof LINK_TYPE; _key: string; href: string };
export type VerifiedBlock =
  | {
      _type: 'block';
      _key: string;
      style: string;
      indent?: number;
      listItem?: string;
      level?: number;
      markDefs: VerifiedLink[];
      children: VerifiedSpan[];
    }
  | { _type: typeof CUSTOM_QUOTE_TYPE; _key: string; text: string; source?: string }
  | {
      _type: typeof QUOTE_TYPE;
      _key: string;
      bookId: string;
      chapterId: string;
      ranges: string;
      text: string;
      runs: { text: string; italic: boolean }[];
      pageLabel: string;
      citation: string;
    };
export type VerifiedPost = { title: string; body: VerifiedBlock[] };
export type Result = { ok: true; post: VerifiedPost } | { ok: false; error: string };

const STYLES = ['normal', 'h2'];
const MARKS = ['strong', 'em', 'underline'];

class Invalid extends Error {}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Invalid(message);
}

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isKey = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);

function verifyLink(def: unknown): VerifiedLink {
  check(isObject(def) && def._type === LINK_TYPE && isKey(def._key), 'Part of the text is malformed.');
  check(!MARKS.includes(def._key), 'Part of the text is malformed.');
  const href = parseLink(def.href);
  check(href, 'A link doesn’t go to a valid web address.');
  return { _type: LINK_TYPE, _key: def._key, href };
}

function verifyQuote(books: Book[], block: Obj, _key: string): VerifiedBlock {
  const book = books.find((b) => b.id === block.bookId);
  check(book, 'A quote refers to a book this site doesn’t have.');
  const chapter = book.chapters.find((c) => c.id === block.chapterId);
  check(chapter, 'A quote refers to a chapter that isn’t in the book.');

  const { ranges } = block;
  check(
    typeof ranges === 'string' && ranges.length <= LIMITS.passagesPerQuote * 20,
    `A quote’s selection is malformed or has too many passages.`,
  );
  const parsed = parseRanges(ranges);
  check(
    parsed.length > 0 && parsed.length <= LIMITS.passagesPerQuote,
    `A quote needs between 1 and ${LIMITS.passagesPerQuote} passages.`,
  );
  // Must be exactly what the picker produces: in bounds, ordered, merged, nothing extra.
  check(
    serializeRanges(normalizeRanges(parsed, chapter)) === ranges,
    'A quote’s selection doesn’t match the chapter. Remove it and add it again.',
  );
  const words = parsed.reduce((sum, [a, b]) => sum + b - a + 1, 0);
  check(words <= LIMITS.wordsPerQuote, `A quote can be at most ${LIMITS.wordsPerQuote} words.`);

  const { text, runs, pageLabel, citation } = condense(book, chapter, parsed);
  return { _type: QUOTE_TYPE, _key, bookId: book.id, chapterId: chapter.id, ranges, text, runs, pageLabel, citation };
}

/** `books` should be built once at server start; each call is then cheap. */
export function verifyPost(books: Book[], input: unknown): Result {
  try {
    check(isObject(input), 'The post wasn’t sent in the expected format.');
    const { title, body } = input;
    check(
      typeof title === 'string' && title.length <= LIMITS.titleLength,
      `The title can be at most ${LIMITS.titleLength} characters.`,
    );
    check(
      Array.isArray(body) && body.length <= LIMITS.blocks,
      `A post can have at most ${LIMITS.blocks} paragraphs and quotes.`,
    );

    const keys = new Set<string>();
    let textLength = 0;
    let quotes = 0;
    const countText = (text: string) => {
      textLength += text.length;
      check(
        textLength <= LIMITS.textLength,
        `A post can be at most ${LIMITS.textLength.toLocaleString('en-US')} characters.`,
      );
    };

    const verified = body.map((block): VerifiedBlock => {
      check(isObject(block), 'Part of the post is malformed.');
      const { _type, _key } = block;
      check(isKey(_key) && !keys.has(_key), 'Part of the post is malformed (missing or repeated block id).');
      keys.add(_key);

      if (_type === QUOTE_TYPE) {
        check(++quotes <= LIMITS.quotes, `A post can have at most ${LIMITS.quotes} quotes.`);
        return verifyQuote(books, block, _key);
      }

      if (_type === CUSTOM_QUOTE_TYPE) {
        const { text, source = '' } = block;
        check(typeof text === 'string' && text.trim(), 'A quote is empty.');
        check(
          text.length <= LIMITS.customQuoteLength,
          `A quote can be at most ${LIMITS.customQuoteLength.toLocaleString('en-US')} characters.`,
        );
        check(
          typeof source === 'string' && source.length <= LIMITS.sourceLength,
          `A quote’s source can be at most ${LIMITS.sourceLength} characters.`,
        );
        countText(text + source);
        return { _type, _key, text: text.trim(), ...(source.trim() ? { source: source.trim() } : {}) };
      }

      check(_type === 'block', 'The post contains something that isn’t allowed, such as an image or embed.');
      const { style, children, markDefs = [], listItem, level = 1 } = block;
      check(typeof style === 'string' && STYLES.includes(style), 'The post uses a text style that isn’t allowed.');
      check(
        listItem === undefined || (typeof listItem === 'string' && LIST_NAMES.includes(listItem)),
        'The post uses a kind of list that isn’t allowed.',
      );
      check(
        typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= LIMITS.listLevel,
        `Lists can be at most ${LIMITS.listLevel} levels deep.`,
      );
      const { indent } = block;
      check(
        indent === undefined ||
          (typeof indent === 'number' && Number.isInteger(indent) && indent >= 0 && indent <= LIMITS.indent),
        `A line can be indented at most ${LIMITS.indent} levels.`,
      );
      check(
        Array.isArray(markDefs) && markDefs.length <= LIMITS.spansPerBlock,
        `A paragraph can have at most ${LIMITS.spansPerBlock} links.`,
      );
      const links = markDefs.map(verifyLink);
      const linkKeys = new Set(links.map((link) => link._key));
      check(linkKeys.size === links.length, 'Part of the text is malformed.');
      check(
        Array.isArray(children) && children.length <= LIMITS.spansPerBlock,
        `A paragraph has too many formatting changes (at most ${LIMITS.spansPerBlock}).`,
      );

      return {
        _type: 'block',
        _key,
        style,
        ...(indent ? { indent: indent as number } : {}),
        ...(listItem ? { listItem, level } : {}),
        markDefs: links,
        children: children.map((span): VerifiedSpan => {
          check(isObject(span) && span._type === 'span' && isKey(span._key), 'Part of the text is malformed.');
          const { text, marks = [] } = span;
          check(typeof text === 'string', 'Part of the text is malformed.');
          countText(text);
          check(
            Array.isArray(marks) &&
              marks.length <= MARKS.length + 1 && // a span can be in one link
              marks.every((m) => MARKS.includes(m) || linkKeys.has(m)) &&
              marks.filter((m) => linkKeys.has(m)).length <= 1,
            'Only bold, italic, underline and links are allowed.',
          );
          return { _type: 'span', _key: span._key, text, marks: [...marks] as string[] };
        }),
      };
    });

    return { ok: true, post: { title, body: verified } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}
