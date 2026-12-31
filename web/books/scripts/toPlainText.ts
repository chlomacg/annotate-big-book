import { readdir, writeFile } from 'node:fs/promises';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import convert from 'convert';
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';

import { titleCase } from 'title-case';

import isWord from 'is-word';
const englishWords = isWord('american-english');

// Compact, page-local word ranges keyed by the original PDF.js text item.
let sourceWordIndexes = new WeakMap<TextItem, { start: number; end: number }>();
const nextBodyWordIndexByPage = new Map<number, number>();
let lastFlattenedPageIndex = -1;

async function main() {
  const mode: string = process.argv[2];
  const dir = 'big-book-pdfs';

  switch (mode) {
    case 'plain-text':
      return makeAllPlainText(dir);
    case 'json':
      if (process.argv.length < 4) {
        console.error('ERROR: Missing output path. Pass the full path of the JSON file to write.');
        process.exit(1);
      }
      return makeAllJson(dir, process.argv[3]);
    case 'debug-plaintext-no-print':
      if (process.argv.length < 4) {
        console.error('ERROR: Missing input path. Pass the full path of the PDF file to debug.');
        process.exit(1);
      }
      return debug(process.argv[3]);
    default:
      console.error(`ERROR: Unknown mode "${mode}". Check the first argument.`);
  }
}

async function makeAllPlainText(directory: string) {
  const plainText = await processDirectory(
    directory,
    (path) => getTextFromPDF(path).then((text) => convertToPlainText(text, path)),
    'Converted to plain text',
  );

  console.log(plainText.join('\n\n'));
}

async function makeAllJson(directory: string, outfile: string) {
  const results = await processDirectory(
    directory,
    async (path) => {
      const text = await getTextFromPDF(path);
      const [lines, italicFontNames] = makeMarkedLines(text, path);
      const parsed = parseMarkedLines(lines, italicFontNames);
      return convertToJsonSections(parsed, path);
    },
    'Built the JSON big book',
  );

  const sections = results.flat();
  const bookJson: BookJson = { sections };

  // Re-log the table-of-contents metadata (development aid).
  // const titlesAndLinks = sections.map(({ title }) => {
  //   const display = titleCase(title.toLowerCase())
  //     .replace(/AA\.?/i, 'AA')
  //     .replace(/\bi+\b/i, (c) => c.toUpperCase());
  //   return { title: display, link: `#${makeTitleLink(display)}` };
  // });
  // console.log(titlesAndLinks);

  // const titlesAndWordCounts = Object.fromEntries(
  //   sections.map(({ title, cumulativeWordCounts }) => {
  //     const display = titleCase(title.toLowerCase())
  //       .replace(/AA\.?/i, 'AA')
  //       .replace(/\bi+\b/i, (c) => c.toUpperCase());
  //     return [makeTitleLink(display), cumulativeWordCounts] as [string, number[]];
  //   }),
  // );
  // console.log(titlesAndWordCounts);

  console.log('Writing to:', path.resolve(outfile));
  try {
    await writeFile(path.resolve(outfile), JSON.stringify(bookJson), 'utf8');
  } catch (err) {
    console.error(`ERROR: Could not write ${path.resolve(outfile)}:`, err);
    process.exitCode = 1;
  }
}

async function debug(file: string) {
  const currentDir = import.meta.dirname;
  const parentDir = currentDir.slice(0, currentDir.lastIndexOf('/'));
  const fullPath = `${parentDir}/big-book-pdfs/${file}`;

  const out = await getTextFromPDF(fullPath).then((text) => convertToPlainText(text, fullPath));
  console.log(out);
}

async function processDirectory<T>(
  directory: string,
  process: (path: string) => Promise<T>,
  processName: string,
): Promise<T[]> {
  const currentDir = import.meta.dirname;
  const parentDir = currentDir.slice(0, currentDir.lastIndexOf('/'));

  const dir = `${parentDir}/${directory}`;
  const files = await readdir(dir);
  files.sort((a, b) => {
    if (a.startsWith('_') && !b.startsWith('_')) return -1;
    if (!a.startsWith('_') && b.startsWith('_')) return 1;
    return a.localeCompare(b);
  });

  const time1 = new Date();
  const out = await Promise.all(files.map((file) => process(`${dir}/${file}`)));
  const time2 = new Date();

  const elapsed2 = convert(time2.getTime() - time1.getTime(), 'ms').to('best');
  console.error(`${processName} in ${elapsed2.toString()}`);

  return out;
}

type BlockOf<T> = {
  item: T;
  file: string;
  position: Position;
  pageIndex: number;
  lineIndex: number;
};

// The origin is in the bottom-left of the page, so a lower y value means lower on the page.
type Position = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type MarkedLine = {
  contents: TextItem[];
  continuationOfPreviousLine: boolean | 'keep hyphen';
} & LineType;

import type * as LineKind from './lib/lineKind.ts';

type LineType =
  | LineKind.Normal
  | LineKind.Chapter
  | LineKind.Title
  | LineKind.Indented
  | LineKind.BigLetter
  | LineKind.PageNumber
  | LineKind.ListItem
  | LineKind.Footnote
  | LineKind.StoryNumber;

async function getTextFromPDF(path: string): Promise<TextContent[]> {
  const doc = await pdfjsLib.getDocument(path).promise;
  const docLength = doc.numPages;
  const pageIndices = [...Array(docLength).keys()].map((i) => i + 1);

  return Promise.all(
    pageIndices.map((i) => {
      return doc.getPage(i).then((page) => page.getTextContent());
    }),
  ).then(async (docTexts) => {
    await doc.destroy();
    return docTexts;
  });
}

function positionOf(item: TextItem): Position {
  const { width, height } = item;

  // If we don't add the height the giant letter that starts the chapter goes later than it should
  const y: number = item.transform[5] + height;
  const x: number = item.transform[4];

  return { x, y, width, height };
}

function makeTitleLink(title: string): string {
  return title
    .toLowerCase()
    .replaceAll(' ', '-')
    .replaceAll(/[()’,.?!]/gu, '');
}

// Fully marks all line and item info
function getBookPageNumber(file: string, pdfPageIndex: number): number {
  // PDF filenames begin with the printed, one-indexed book page. Preface PDFs
  // use an underscore prefix and are represented by negative page numbers.
  const filename = path.basename(file);
  const match = filename.match(/^(_?)(\d+)/);
  if (!match) {
    throw new Error(`Cannot determine book page number from PDF filename: ${filename}`);
  }

  const page = Number(match[2]) + pdfPageIndex;
  return match[1] === '_' ? -page : page;
}

function makeMarkedLines(content: TextContent[], file: string): [BlockOf<MarkedLine>[], string[]] {
  const textItems: BlockOf<TextItem>[] = content.flatMap((c, pdfPageIndex) =>
    c.items
      .filter((item) => 'str' in item)
      .map((item, lineIndex) => ({
        item,
        position: positionOf(item),
        file,
        pageIndex: getBookPageNumber(file, pdfPageIndex),
        lineIndex,
      }))
      .sort((a, b) => {
        return b.position.y - a.position.y || a.position.x - b.position.x;
      }),
  );

  const lines = getGraphicalLines(textItems);

  const fontNames = Map.groupBy(
    lines.flatMap(({ item }) => item.contents.map(({ str, fontName }) => ({ str, fontName }))),
    ({ str }) => str,
  );

  const stringsByFontName = Map.groupBy(
    lines.flatMap(({ item }) => item.contents.map(({ str, fontName }) => ({ str, fontName }))),
    ({ fontName }) => fontName,
  );

  const italicPhrases = [
    'This is the Foreword as it appeared in the first', // 1st foreword
    'Figures given in this foreword describe the', // 2nd

    ...Array.from({ length: 11 }, (_, i) => `Chapter ${i + 1}`), // Chapters 1-11

    'How Forty-Two Alcoholics', // Personal stories intro pages

    'Dr. Bob and the nine men and women who here tell', // Part I
    'jails. Some were drinking heavily, and there had been occa-', // Part II
    'Others wanted to die.', // Part III

    'recovery depends upon A.A. unity.', // Twelve Traditions
    'Willingness, honesty and open', // Spiritual Experience
    'nominal cost through most A.A. groups or from Box', // Medical view on AA
    'for World Service', // Twelve Concepts
    ['The', 'Living', 'Church'], // The religious view on AA
    'los Doce Pasos',
  ];

  const italicFontNames = italicPhrases
    .map((x) => {
      if (typeof x === 'string') {
        const str = x;
        return fontNames.get(str)?.[0].fontName;
      } else {
        const phrases = x;
        let result = undefined;
        stringsByFontName.forEach((xs, fontName) => {
          if (xs.every(({ str }) => phrases.includes(str))) result = fontName;
        });

        return result;
      }
    })
    .filter((x) => typeof x === 'string');

  markLines(lines);
  markBrokenWords(lines);
  markIndents(lines, italicFontNames);
  markFootnotes(lines);

  return [lines, italicFontNames];
}

import {
  type BodyText,
  type BookJson,
  type Footnote,
  type FootnoteReference,
  type PageBreak,
  type ParagraphBody,
  type ParagraphBodyItem,
  type Parsed,
  type SectionItemJson,
  type SectionJson,
  type Title,
} from './lib/parsedText.ts';
import { parseListNumberOrLetter } from './lib/parseInt.ts';
import path from 'node:path';
import type { ChapterId } from '../../src/lib/utils.ts';

function splitBySection(
  arr: Parsed[],
  titleIndices: number[],
  titles: string[],
): { title: string; section: Parsed[] }[] {
  const bounds = [...titleIndices, arr.length];
  const groups: { title: string; section: Parsed[] }[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    groups.push({ title: titles[i], section: arr.slice(bounds[i], bounds[i + 1]) });
  }
  return groups;
}

function convertToJsonSections(parsed: Parsed[], path: string): SectionJson[] {
  const titles = parsed
    .map((p, i) => [p, i] as [Parsed, number])
    .filter(([p]) => p.kind === 'title')
    .sort(([, a], [, b]) => a - b) as [Title, number][];

  const onPage165 = path.split('/').at(-1)?.startsWith('165');

  const titleIndices = titles.map(([, i]) => i);
  const titleNames = titles.map(([p]) =>
    titleCase(p.text.toLowerCase())
      .replace(/AA\.?/i, 'AA')
      .replace(/\bi+\b/i, (c) => c.toUpperCase()),
  );

  const groupedByTitles = onPage165
    ? [{ title: 'Personal Stories', section: parsed }]
    : splitBySection(parsed, titleIndices, titleNames);

  return groupedByTitles.map(({ title, section }) => {
    const chapterId = (title ? makeTitleLink(title) : '165') as ChapterId;
    const items = section.map(convertItemToJson);
    const wordCounts = items.map((i) => i.wordCount).filter((x) => x !== 0);
    const cumulativeWordCounts = wordCounts.map((_, i, arr) => arr.slice(0, i + 1).reduce((a, b) => a + b, 0));
    return { title, chapterId, items, cumulativeWordCounts };
  });
}

function convertItemToJson(p: Parsed): SectionItemJson {
  switch (p.kind) {
    case 'title':
      return { kind: 'title', text: p.text, wordCount: 0 };
    case 'chapter':
      return { kind: 'chapter', text: p.text, wordCount: 0 };
    case 'centered':
      return {
        kind: 'centered',
        lines: p.lines,
        wordCount: p.lines.map((ps) => countWords(ps.body)).reduce((a, b) => a + b, 0),
      };
    case 'footnote':
      return {
        kind: 'footnote',
        symbol: p.symbol,
        pageIndex: p.pageIndex,
        body: p.body,
        wordCount: countWords(p.body),
      };
    case 'tombstone doggerel':
      return { kind: 'tombstone doggerel', wordCount: 24 };
    case 'resentments table':
      return { kind: 'resentments table', wordCount: 101 };
    case 'paragraph':
      return {
        kind: 'paragraph',
        className: paragraphClassName(p.indentLevel, p.baseline, p.singleLine),
        indentLevel: p.indentLevel,
        baseline: p.baseline,
        singleLine: p.singleLine,
        body: p.body,
        wordCount: countWords(p.body),
      };
    case 'list':
      return {
        kind: 'list',
        listStyle: p.listStyle,
        items: p.items,
        wordCount: p.items.map((x) => countWords(x)).reduce((a, b) => a + b, 0),
      };
  }
}

function countWords(body: ParagraphBody): number {
  return body
    .map((item) => {
      switch (item.kind) {
        case 'footnote reference':
        case 'linebreak':
        case 'pagebreak':
          return 0;
        case 'text':
          return item.text.split(/\s+/).length;
      }
    })
    .reduce((a, b) => a + b, 0);
}

function paragraphClassName(indentLevel: number, baseline: number | undefined, singleLine: boolean): string {
  const singleLineStyle = singleLine ? '' : 'my-4 ';
  const indentStyle = indentLevel
    ? `md:${indentLevel < 0 ? '-' : ''}indent-${Math.abs(indentLevel) * 3} ${indentLevel < 0 ? '-' : ''}indent-${Math.abs(indentLevel * 2)} `
    : '';
  const baselineStyle = baseline ? `lg:mx-${baseline * 3} mx-${Math.round(baseline * 1.5)} ` : '';
  return `${singleLineStyle}${indentStyle}${baselineStyle}`;
}

function convertToPlainText(content: TextContent[], path: string): string {
  const [lines, italicFontNames] = makeMarkedLines(content, path);

  const parsed = parseMarkedLines(lines, italicFontNames);

  return parsed
    .map((p) => {
      switch (p.kind) {
        case 'chapter':
          return '\n\n\n' + p.text;
        case 'title':
          return '\n\n' + p.text + '\n\n';
        case 'footnote':
          return (
            `\n\n\n${p.symbol}: ` +
            p.body
              .map((ps) => {
                switch (ps.kind) {
                  case 'text':
                    return ps.spaceBefore + ps.text;
                  case 'footnote reference':
                    return ps.symbol;
                }
              })
              .join('') +
            '\n\n\n\n'
          );
        case 'paragraph':
          const body = p.body
            .map((ps) => {
              switch (ps.kind) {
                case 'text':
                  return ps.spaceBefore + ps.text;
                case 'footnote reference':
                  return ps.symbol;
                case 'linebreak':
                  return '\n';
              }
            })
            .join('');

          return '\t' + body;
        case 'list':
          return p.items
            .map(
              (item, i) =>
                `${i + 1}. ` +
                item
                  .map((ps) => {
                    switch (ps.kind) {
                      case 'text':
                        return ps.spaceBefore + ps.text;
                      case 'footnote reference':
                        return ps.symbol;
                    }
                  })
                  .join(''),
            )
            .join(' ');
      }
    })
    .join('\n');
}

// lets not print the title of the book randomly
// 'To wives' in the title has an asterisk, so print that one but not the subsequent page headers
const printedTitles: string[] = [
  'ALCOHOLICS ANONYMOUS',
  'TO HANDLE SOBRIETY',
  'ALCOHOLIC ANONYMOUS NUMBER THREE',
  'THE HOUSEWIFE WHO DRANK AT HOME',
  'MY BOTTLE, MY RESENTMENTS, AND ME',
];

const titlesAlwaysPrinted: string[] = [
  'PART I',
  'PIONEERS OF A.A.',
  'PART II',
  'THEY STOPPED IN TIME',
  'PART III',
  'THEY LOST NEARLY ALL',
];

function parseMarkedLines(lines: BlockOf<MarkedLine>[], italicFontNames: string[]): Parsed[] {
  // Index only text that the parser actually emits as body content. Titles, chapter labels,
  // page numbers, and other classified non-body lines never pass through this allocator.
  sourceWordIndexes = new WeakMap<TextItem, { start: number; end: number }>();
  nextBodyWordIndexByPage.clear();
  lastFlattenedPageIndex = -1;
  type Context = {
    lineLastSeen?: BlockOf<MarkedLine>;
    blockCurrentlyIn?: Exclude<Parsed, Footnote>; // Usually gonna be a paragraph, could be a list
    footnoteCurrentlyIn?: Footnote; // footnotes often interrupt paragraphs
    titleToPush?: { title: Title; page: number };
  };
  const context: Context = {};

  const parsed: Parsed[] = [];

  function pushContext(currentPage: number) {
    if (context.titleToPush !== undefined) {
      parsed.push(context.titleToPush.title);
      context.titleToPush = undefined;
    }
    if (context.blockCurrentlyIn !== undefined) {
      parsed.push(context.blockCurrentlyIn);
      context.blockCurrentlyIn = undefined;
    }
    if (context.footnoteCurrentlyIn && context.footnoteCurrentlyIn.pageIndex !== currentPage) {
      parsed.push(context.footnoteCurrentlyIn);
      context.footnoteCurrentlyIn = undefined;
    }
  }

  let skipping = false;
  let doctorsOpinionBaselineAdjustment = 0;

  lines.forEach((line) => {
    // we dont like these guys very much.
    if (['page number'].includes(line.item.kind)) return;

    while (line.item.contents.at(0)?.str.length == 0) line.item.contents = line.item.contents.slice(1);
    if (line.item.contents.length == 0) return;

    let currBlock = context.blockCurrentlyIn;

    const enteringList = line.item.kind === 'list item' && currBlock?.kind !== 'list';
    const leavingList =
      currBlock?.kind === 'list' &&
      line.item.kind !== 'list item' &&
      line.item.kind !== 'normal' &&
      (line.item.kind !== 'indented' || line.item.centered || line.item.indentLevel <= 2);
    const enteringBlockQuote =
      currBlock?.kind !== 'list' &&
      line.item.kind === 'indented' &&
      ((line.item.centered && currBlock?.kind !== 'centered') || (!line.item.centered && line.item.indentLevel > 2));
    const enteringCenteredText = currBlock?.kind !== 'centered' && line.item.kind === 'indented' && line.item.centered;
    const leavingCenteredText =
      currBlock?.kind === 'centered' && (line.item.kind !== 'indented' || !line.item.centered);
    const leavingParagraph =
      currBlock?.kind === 'paragraph' &&
      line.item.kind === 'indented' &&
      currBlock.baseline !== undefined &&
      line.item.indentLevel !== currBlock.baseline;
    const isFootnoteSymbol =
      ['indented', 'normal'].includes(line.item.kind) && line.item.contents.map((i) => i.str).join('') === '*';

    const pushLastBlock: boolean =
      line.item.kind !== 'title' &&
      !isFootnoteSymbol &&
      (['big letter', 'chapter'].includes(line.item.kind) ||
        enteringList ||
        leavingList ||
        leavingParagraph ||
        enteringCenteredText ||
        leavingCenteredText ||
        enteringBlockQuote ||
        (line.item.kind === 'normal' &&
          currBlock?.kind !== 'paragraph' &&
          currBlock?.kind !== 'list' &&
          !context.footnoteCurrentlyIn));

    if (pushLastBlock) pushContext(line.pageIndex);
    currBlock = context.blockCurrentlyIn;

    const enteringAdjustmentPage = ['craving for liquor, and this often requires a definite'].some((x) =>
      context.lineLastSeen?.item.contents
        .map((i) => i.str)
        .join(' ')
        .includes(x),
    );

    const leavingAdjustmentPage = ['main to pray'].some((x) =>
      context.lineLastSeen?.item.contents
        .map((i) => i.str)
        .join(' ')
        .includes(x),
    );

    if (enteringAdjustmentPage) {
      doctorsOpinionBaselineAdjustment = 2;
    } else if (leavingAdjustmentPage) {
      doctorsOpinionBaselineAdjustment = 0;
    }

    const enteringTombstoneDoggerel = context.lineLastSeen?.item.contents
      .map((i) => i.str)
      .join(' ')
      .includes('doggerel on an old tombstone');
    const leavingTombstoneDoggerel = line.item.contents
      .map((i) => i.str)
      .join(' ')
      .startsWith('Ominous warning');

    const enteringResentmentsTable = context.lineLastSeen?.item.contents
      .map((i) => i.str)
      .join(' ')
      .startsWith('We were usually as definite as this example');
    const leavingResentmentsTable = line.item.contents
      .map((i) => i.str)
      .join(' ')
      .startsWith('We went back through our lives');

    if (enteringResentmentsTable || enteringTombstoneDoggerel) {
      skipping = true;
      pushContext(context.lineLastSeen!.pageIndex);
    }

    if (skipping) {
      if (leavingResentmentsTable) {
        skipping = false;
        parsed.push({ kind: 'resentments table' });
      } else if (leavingTombstoneDoggerel) {
        skipping = false;
        parsed.push({ kind: 'tombstone doggerel' });
      } else return;
    }

    switch (line.item.kind) {
      case 'big letter':
        // TODO: add indent level detection
        context.blockCurrentlyIn = {
          kind: 'paragraph',
          indentLevel: 2,
          singleLine: false,
          body: flattenLine(line.item.contents, line.pageIndex, italicFontNames, true),
        };

        break;

      case 'list item':
        function detectListStyle(marker: string) {
          if (marker.charAt(0) == '(') marker = marker.slice(1);
          switch (marker.charAt(0)) {
            case 'a':
              return 'alpha-parentheses';
            case 'i':
              return '[lower-roman]';
            case 'I':
              return '[upper-roman]';
            case '1':
            default:
              return 'decimal';
          }
        }

        if (context.blockCurrentlyIn?.kind !== 'list')
          context.blockCurrentlyIn = { kind: 'list', items: [], listStyle: detectListStyle(line.item.number[0]) };

        if (line.item.continuationOfPreviousLine && context.blockCurrentlyIn.items.length > 0) {
          const lastItem = context.blockCurrentlyIn.items.pop()!;
          const lastInLastItem = lastItem.pop()!;

          lastItem.push(...joinLines(lastInLastItem, line, italicFontNames));
          context.blockCurrentlyIn.items.push(lastItem);
        } else if (line.item.continuationOfPreviousLine && context.blockCurrentlyIn.items.length == 0) {
          console.error(
            `WARNING: Context empty in file ${line.file}, page ${line.pageIndex} but the following line is continuing a previous line:`,
          );
          console.error(`${line.item.contents.map(({ str }) => str).join(' ')}`);
          console.error('Skipping this line during parsing.');
        } else {
          const [numberStr] = line.item.number;

          function skip() {
            while (line.item.contents[0].str.length == 0) line.item.contents = line.item.contents.slice(1);
            line.item.contents[0].str = line.item.contents[0].str.substring(1);
            while (line.item.contents[0].str.length == 0) line.item.contents = line.item.contents.slice(1);
          }

          for (let i = 0; i < numberStr.length; i++)
            if (line.item.contents[0].str.charAt(0) == numberStr.charAt(i)) {
              skip();
            } else {
              console.error('???????/: c=', line.item.contents[0].str.charAt(0), "| n='" + numberStr.charAt(i) + "'");
            }

          context.blockCurrentlyIn.items.push(flattenLine(line.item.contents, line.pageIndex, italicFontNames));
        }
        break;

      case 'footnote':
        context.footnoteCurrentlyIn = {
          kind: 'footnote',
          symbol: line.item.symbol,
          pageIndex: line.pageIndex,
          body: flattenLine(line.item.contents.slice(1), line.pageIndex, italicFontNames),
        };
        break;
      case 'chapter':
        parsed.push({ kind: 'chapter', text: `Chapter ${line.item.chapter}` });
        break;
      case 'title':
        const currentTitle = line.item.title;
        const alreadyPrinted = printedTitles.includes(currentTitle);
        if (!alreadyPrinted || titlesAlwaysPrinted.includes(currentTitle)) {
          if (context.titleToPush === undefined) {
            pushContext(context.lineLastSeen?.pageIndex ?? line.pageIndex);
            context.titleToPush = {
              title: {
                kind: 'title',
                text: normalizeText(currentTitle),
              },
              page: line.pageIndex,
            };
          } else context.titleToPush.title.text += ' ' + normalizeText(currentTitle);

          printedTitles.push(currentTitle);
        }
        break;

      case 'indented':
        if (line.item.centered && currBlock?.kind === 'centered') {
          const lastItem = currBlock.lines.at(-1);
          const isSecondLine = lastItem && lastItem.baseline === undefined;
          if (isSecondLine || lastItem?.baseline === line.item.indentLevel + doctorsOpinionBaselineAdjustment) {
            const lastItemOfLast = lastItem!.body.pop()!;
            lastItem!.body.push(...joinLines(lastItemOfLast, line, italicFontNames));
            if (isSecondLine) lastItem!.baseline = line.item.indentLevel + doctorsOpinionBaselineAdjustment;
          } else {
            const body = flattenLine(line.item.contents, line.pageIndex, italicFontNames);
            currBlock.lines.push({ body, indent: line.item.indentLevel });
          }
        } else if (line.item.centered) {
          context.blockCurrentlyIn = {
            kind: 'centered',
            lines: [
              { body: flattenLine(line.item.contents, line.pageIndex, italicFontNames), indent: line.item.indentLevel },
            ],
          };
        } else if (currBlock?.kind == 'list') {
          const lastItemofLastItem = currBlock.items.at(-1)!.pop()!;

          currBlock.items.at(-1)!.push(...joinLines(lastItemofLastItem, line, italicFontNames));
        } else if (context.footnoteCurrentlyIn?.pageIndex == line.pageIndex) {
          const lastItem = context.footnoteCurrentlyIn.body.pop()!;

          context.footnoteCurrentlyIn.body.push(...joinLines(lastItem, line, italicFontNames));
        } else if (isFootnoteSymbol && currBlock?.kind === 'paragraph') {
          currBlock.body.push({ kind: 'footnote reference', symbol: '*', pageOfReferencedFootnote: line.pageIndex });
        } else if (
          currBlock?.kind == 'paragraph' &&
          (currBlock.baseline === line.item.indentLevel + doctorsOpinionBaselineAdjustment ||
            (currBlock.baseline === undefined &&
              currBlock.indentLevel < 16 &&
              line.item.indentLevel + doctorsOpinionBaselineAdjustment <= currBlock.indentLevel))
        ) {
          const lastItem = currBlock.body.pop()!;

          currBlock.body.push(...joinLines(lastItem, line, italicFontNames));
          currBlock.baseline = line.item.indentLevel + doctorsOpinionBaselineAdjustment;
          currBlock.singleLine = false;
        } else {
          pushContext(line.pageIndex);
          context.blockCurrentlyIn = {
            kind: 'paragraph',
            indentLevel: line.item.indentLevel + doctorsOpinionBaselineAdjustment,
            singleLine: true,
            body: [...flattenLine(line.item.contents, line.pageIndex, italicFontNames)],
          };
        }
        break;
      case 'normal':
        const currFootnote = context.footnoteCurrentlyIn;

        if (currFootnote?.pageIndex == line.pageIndex) {
          const lastItem = currFootnote.body.pop()!;

          currFootnote.body.push(...joinLines(lastItem, line, italicFontNames));
        } else if (currBlock?.kind == 'paragraph') {
          currBlock.singleLine = false;
          currBlock.baseline = doctorsOpinionBaselineAdjustment;

          if (currBlock.body.at(-1)?.kind == 'text') {
            const lastItem = currBlock.body.pop()!;
            currBlock.body.push(...joinLines(lastItem, line, italicFontNames));
          } else {
            currBlock.body.push(...flattenLine(line.item.contents, line.pageIndex, italicFontNames));
          }
        } else if (currBlock?.kind == 'list' && currBlock.items.at(-1)?.at(-1)?.kind == 'text') {
          const lastItemofLastItem = currBlock.items.at(-1)!.pop()!;

          currBlock.items.at(-1)!.push(...joinLines(lastItemofLastItem, line, italicFontNames));
        } else if (currBlock === undefined) {
          context.blockCurrentlyIn = {
            kind: 'paragraph',
            indentLevel: 0 + doctorsOpinionBaselineAdjustment,
            baseline: 0 + doctorsOpinionBaselineAdjustment,
            singleLine: true,
            body: [...flattenLine(line.item.contents, line.pageIndex, italicFontNames)],
          };
        } else {
          console.error(
            `ERROR during parsing: blockKind = ${currBlock?.kind} | line: ${line.item.contents.map(({ str }) => str).join(' ')}`,
          );
        }
        break;
    }
    context.lineLastSeen = line;
  });

  // + 1 so that the footnote gets pushed for sure
  pushContext(context.lineLastSeen!.pageIndex + 1);

  return parsed;
}

function joinLines(
  lastItem: ParagraphBodyItem,
  nextLine: BlockOf<MarkedLine>,
  italicFontNames: string[],
  preserveLineBreak = false,
): ParagraphBodyItem[] {
  const nextFlattened = flattenLine(nextLine.item.contents, nextLine.pageIndex, italicFontNames) as unknown as (
    ParagraphBodyItem | PageBreak
  )[];
  const pageBreaks = nextFlattened.filter((item) => item.kind === 'pagebreak') as PageBreak[];
  const nextTextItems = nextFlattened.filter((item) => item.kind !== 'pagebreak') as (BodyText | FootnoteReference)[];

  // Keep page boundaries explicit, but still join a word split across pages.
  // The text remains in separate ranges on either side of the pagebreak.
  if (pageBreaks.length > 0) {
    const continuation = nextLine.item.continuationOfPreviousLine;
    let adjustedLastItem = lastItem;
    let adjustedNextTextItems = nextTextItems;

    if (continuation && lastItem.kind === 'text') {
      adjustedLastItem = {
        ...lastItem,
        text: continuation === true ? lastItem.text.replace(/-?\s*$/, '') : lastItem.text.replace(/\s*$/, ''),
      };
    }

    if (continuation && nextTextItems[0]?.kind === 'text') {
      adjustedNextTextItems = [
        { ...nextTextItems[0], text: nextTextItems[0].text.replace(/^\s+/, '') },
        ...nextTextItems.slice(1),
      ];
    }

    return [
      adjustedLastItem,
      ...(pageBreaks as unknown as ParagraphBodyItem[]),
      ...(adjustedNextTextItems as ParagraphBodyItem[]),
    ];
  }

  const firstOfNext = nextTextItems[0];
  const firstOfNextItalicized = firstOfNext?.kind === 'text' && firstOfNext.style.italicized;
  if (lastItem.kind !== 'text' || lastItem.style.italicized !== firstOfNextItalicized) {
    const [first, ...rest] = nextTextItems;
    if (first?.kind === 'text') return [lastItem, { ...first, spaceBefore: ' ' }, ...(rest as ParagraphBodyItem[])];
    return [lastItem, ...(nextTextItems as ParagraphBodyItem[])];
  }

  let text = lastItem.text;
  const continuation = nextLine.item.continuationOfPreviousLine;
  const firstElement = firstOfNext;
  const afterFirstElement = nextTextItems.slice(1);
  const [, firstWord, afterFirstWord] =
    firstElement?.kind === 'text' ? (firstElement.text.match(/^([\w\p{P}]+) *(.*)/u) ?? ['', '', '']) : ['', '', ''];

  switch (continuation) {
    case true:
      text = text.replace(/-$/, '').replace(/ *$/, '');
      break;
    case 'keep hyphen':
      // The source hyphen is retained in lastItem.text.
      break;
    case false:
      if (text.length > 0) text += ' ';
      break;
  }

  const space = firstWord && afterFirstWord ? ' ' : '';
  const style = lastItem.style;
  const { spaceBefore } = lastItem;
  const firstRange =
    firstElement?.kind === 'text' ? (firstElement as BodyText & { wordRange?: [number, number] }) : undefined;
  const lastRange = lastItem as BodyText & { wordRange?: [number, number] };

  if (preserveLineBreak) {
    if (continuation) {
      text += firstWord;
      return [
        {
          ...lastItem,
          text,
          style,
          spaceBefore,
          wordRange: [
            lastRange.wordRange?.[0] ?? firstRange?.wordRange?.[0] ?? 0,
            firstRange?.wordRange?.[0] ?? lastRange.wordRange?.[1] ?? 0,
          ],
        } as BodyText,
        {
          ...(firstElement as BodyText),
          text: afterFirstWord,
          style,
          spaceBefore: ' ',
          wordRange: firstRange?.wordRange ? [firstRange.wordRange[0] + 1, firstRange.wordRange[1]] : undefined,
        } as BodyText,
        ...(afterFirstElement as ParagraphBodyItem[]),
      ];
    }
    return [
      lastItem,
      { ...(firstElement as BodyText), text: firstWord + space + afterFirstWord, spaceBefore: ' ' },
      ...(afterFirstElement as ParagraphBodyItem[]),
    ];
  }

  text += firstWord + space + afterFirstWord;
  return [
    {
      ...lastItem,
      text,
      wordRange: [lastRange.wordRange?.[0] ?? 0, firstRange?.wordRange?.[1] ?? lastRange.wordRange?.[1] ?? 0],
    } as BodyText,
    ...(afterFirstElement as ParagraphBodyItem[]),
  ];
}

function flattenLine(
  line: TextItem[],
  pageNumber: number,
  italicFontNames: string[],
  bigLetter = false,
): (BodyText | FootnoteReference)[] {
  let last: TextItem | undefined = undefined;
  const flattened: (BodyText | FootnoteReference | PageBreak)[] = [];
  if (lastFlattenedPageIndex !== pageNumber) {
    flattened.push({ kind: 'pagebreak', newPage: pageNumber });
    lastFlattenedPageIndex = pageNumber;
  }
  for (let i = 0; i < line.length; i++) {
    const { x } = positionOf(line[i]);
    const lastPosition = last && positionOf(last);

    const spaceBeforeCurrent = lastPosition ? x - lastPosition.x - lastPosition.width : 0;

    const secondItemAsText =
      line
        .at(1)
        ?.str.match(/^(\w+)/u)
        ?.at(1) ?? '';
    const firstWord = line[0].str + secondItemAsText;

    const spaceToAdd =
      bigLetter && i == 1
        ? englishWords.check(firstWord.toLowerCase()) || englishWords.check(firstWord)
          ? ''
          : ' '
        : spaceBeforeCurrent > 2 || line[i].str.startsWith('—')
          ? ' '
          : '';

    if (isFootnoteSymbol(line[i].str)) {
      flattened.push({ kind: 'footnote reference', symbol: line[i].str, pageOfReferencedFootnote: pageNumber });
    } else {
      const currentIsItalic = italicFontNames.includes(line[i].fontName) && line[i].str !== 'W';

      const lastFlattened = flattened.at(-1);
      const addLastStr =
        lastFlattened !== undefined &&
        lastFlattened.kind === 'text' &&
        lastFlattened?.style.italicized === currentIsItalic;

      if (addLastStr) flattened.pop();
      const merged = addLastStr ? lastFlattened.text + spaceToAdd + line[i].str : line[i].str;

      // emdashes are often in the middle of TextItems, so we do this hacky nonsense
      const text = normalizeText(merged);

      const style = { italicized: currentIsItalic };

      // Allocate indexes lazily, here, rather than while scanning the PDF. This function
      // is only used for body text (paragraphs, centered text, lists, and footnotes), so
      // headings, titles, chapter labels, and page numbers are excluded automatically.
      let currentRange = sourceWordIndexes.get(line[i]);
      if (!currentRange) {
        const wordCount = line[i].str.match(/\S+/gu)?.length ?? 0;
        if (wordCount > 0) {
          const start = nextBodyWordIndexByPage.get(pageNumber) ?? 0;
          currentRange = { start, end: start + wordCount - 1 };
          sourceWordIndexes.set(line[i], currentRange);
          nextBodyWordIndexByPage.set(pageNumber, currentRange.end + 1);
        }
      }
      const previousRange = addLastStr ? (lastFlattened as BodyText & { wordRange?: [number, number] }) : undefined;
      flattened.push({
        kind: 'text',
        text,
        style,
        spaceBefore: addLastStr ? lastFlattened.spaceBefore : spaceToAdd,
        ...(currentRange && {
          wordRange: [previousRange?.wordRange?.[0] ?? currentRange.start, currentRange.end],
        }),
      } as BodyText);
    }

    last = line[i];
  }

  return flattened as unknown as (BodyText | FootnoteReference)[];
}

const footnoteSymbols = ['*'];

function isFootnoteSymbol(s: string): boolean {
  return footnoteSymbols.includes(s);
}

// Returns an array of the lines that are graphically represented. The lines do not
// merge the words split across line breaks, and the lines do not contain empty TextItems.
function getGraphicalLines(document: BlockOf<TextItem>[]): BlockOf<MarkedLine>[] {
  const nonEmpty = document.filter((b) => b.item.str.trim().length > 0);
  const lines: BlockOf<MarkedLine>[] = [];
  let currentLine: BlockOf<MarkedLine> | undefined = undefined;
  let anchorBaseline = 0;
  let anchorHeight = 0;

  function flushLine() {
    if (!currentLine) return;
    currentLine.item.contents.sort((a, b) => positionOf(a).x - positionOf(b).x);
    currentLine.position = positionOf(currentLine.item.contents[0]);
    lines.push(currentLine);
    currentLine = undefined;
    anchorBaseline = 0;
    anchorHeight = 0;
  }

  for (const current of nonEmpty) {
    if (currentLine) {
      const prevWasBigLetter =
        currentLine.item.contents.length === 1 &&
        currentLine.item.contents[0].str.length === 1 &&
        currentLine.position.height > 20;

      const currMid = current.position.y - current.position.height / 2;
      const anchorTop = anchorBaseline + anchorHeight;
      const overlapsLine = currMid >= anchorBaseline && currMid <= anchorTop;

      if (!prevWasBigLetter && (!overlapsLine || current.pageIndex > currentLine.pageIndex)) {
        flushLine();
      }
    }

    if (!currentLine) {
      currentLine = {
        ...current,
        item: { contents: [], kind: 'normal', continuationOfPreviousLine: false },
      };
      anchorBaseline = current.position.y - current.position.height;
      anchorHeight = current.position.height;
    } else if (current.position.height <= 20 && (anchorHeight > 20 || current.position.height > anchorHeight)) {
      anchorBaseline = current.position.y - current.position.height;
      anchorHeight = current.position.height;
    }

    currentLine.item.contents.push(current.item);
  }

  flushLine();
  return lines;
}

// a generic helper function to convert an array of tuples to a record
function makeRecord<const T extends readonly (readonly [PropertyKey, unknown])[]>(tuples: T) {
  return Object.fromEntries(tuples) as {
    [K in T[number][0]]: Extract<T[number], readonly [K, unknown]>[1];
  };
}

const titles = makeRecord(
  [
    'Alcoholics Anonymous',
    'The Doctor’s Opinion',
    'Title Page',
    'Copyright Information',
    'Preface',
    'Foreword to First Edition',
    'Foreword to Second Edition',
    'Foreword to Third Edition',
    'Foreword to Fourth Edition',
    'The Doctors Opinion',
    'Bill’s Story',
    'There is a Solution',
    'More About Alcoholism',
    'We Agnostics',
    'How It Works',
    'Into Action',
    'Working With Others',
    'To Wives *',
    'To Wives',
    'The Family Afterward',
    'To Employers',
    'A Vision For You',
    'Personal Stories',

    'PART I',
    'PIONEERS OF A.A.',
    'DOCTOR BOB’S NIGHTMARE',
    'ALCOHOLIC ANONYMOUS',
    'NUMBER THREE',
    'ALCOHOLIC ANONYMOUS NUMBER THREE',
    'GRATITUDE IN ACTION',
    'WOMEN SUFFER TOO',
    'OUR SOUTHERN FRIEND',
    'THE VICIOUS CYCLE',
    'JIM’S STORY',
    'THE MAN WHO MASTERED FEAR',
    'HE SOLD HIMSELF SHORT',
    'THE KEYS OF THE KINGDOM',

    'PART II',
    'THEY STOPPED IN TIME',
    'THE MISSING LINK',
    'FEAR OF FEAR',
    'THE HOUSEWIFE WHO DRANK',
    'AT HOME',
    'THE HOUSEWIFE WHO DRANK AT HOME',
    'PHYSICIAN, HEAL THYSELF!',
    'MY CHANCE TO LIVE',
    'STUDENT OF LIFE',
    'CROSSING THE RIVER OF DENIAL',
    'BECAUSE I’M AN ALCOHOLIC',
    'IT MIGHT HAVE BEEN WORSE',
    'TIGHTROPE',
    'FLOODED WITH FEELING',
    'WINNER TAKES ALL',
    'ME AN ALCOHOLIC?',
    'THE PERPETUAL QUEST',
    'A DRUNK, LIKE YOU',
    'ACCEPTANCE WAS THE ANSWER',
    'WINDOW OF OPPORTUNITY',

    'PART III',
    'THEY LOST NEARLY ALL',
    'MY BOTTLE, MY RESENTMENTS,',
    'MY BOTTLE, MY RESENTMENTS, AND ME',
    'AND ME',
    'HE LIVED ONLY TO DRINK',
    'SAFE HAVEN',
    'LISTENING TO THE WIND',
    'TWICE GIFTED',
    'BUILDING A NEW LIFE',
    'ON THE MOVE',
    'A VISION OF RECOVERY',
    'GUTTER BRAVADO',
    'EMPTY ON THE INSIDE',
    'GROUNDED',
    'ANOTHER CHANCE',
    'A LATE START',
    'LATE START',
    'FREEDOM FROM BONDAGE',
    'A.A. TAUGHT HIM TO HANDLE',
    'SOBRIETY',
    'TO HANDLE SOBRIETY',

    'Appendices',
    'The A.A. Tradition',
    'The Twelve Traditions',
    ['( THE LONG FORM )', 'TWELVE TRADITIONS, LONG FORM'],
    'Spiritual Experience',
    'The Medical View On A.A.',
    'The Lasker Award',
    'The Religious View on A.A.',
    'How to Get in Touch With A.A.',
    'The Twelve Concepts (Short Form)',
  ].map((x) => (typeof x == 'string' ? [x.toUpperCase(), x.toUpperCase()] : (x as [string, string]))),
);
// Marks lines that continue a word from a previous line
function markBrokenWords(lines: BlockOf<MarkedLine>[]) {
  // We manually manage the "last" element instead of using lines.at(i - 1) so we can skip the
  // title and page numbers while preserving the last body line
  let last: BlockOf<MarkedLine> | undefined = undefined;

  for (let i = 0; i < lines.length; i++) {
    const current = lines[i];

    // Skip title lines, etc.
    if (['title', 'chapter', 'page number'].includes(current.item.kind)) continue;

    // Skip the first body line
    if (!last) {
      last = current;
      continue;
    }

    const firstItemOfCurrent = current.item.contents[0];
    const lastItemOfLast = last.item.contents[last.item.contents.length - 1];

    // Find the candidates for a word broken across lines
    const firstWordInCurrentItem: string | undefined = firstItemOfCurrent.str.match(/^(-?[\w’]+)/u)?.at(1);
    const firstWordInCurrentItemIsWord: boolean =
      firstWordInCurrentItem != undefined && englishWords.check(firstWordInCurrentItem);

    const lastWordInLastItem: string | undefined = lastItemOfLast.str.match(/\b([\w’]+) ?-?$/)?.at(1);
    const lastWordInLastItemIsWord: boolean = lastWordInLastItem != undefined && englishWords.check(lastWordInLastItem);
    const hyphenBetween: boolean = last != undefined && /-$/.test(lastItemOfLast.str);

    const wordsNotInDictionary = ['Plattsburg', 'baffling'];

    const wordSpanningAcrossLines: string | undefined =
      lastWordInLastItem && lastWordInLastItem + firstWordInCurrentItem;
    const wordSpanningAcrossLinesIsWord: boolean =
      wordSpanningAcrossLines != undefined &&
      (wordsNotInDictionary.includes(wordSpanningAcrossLines) ||
        englishWords.check(wordSpanningAcrossLines) ||
        englishWords.check(wordSpanningAcrossLines.toLowerCase()));

    const wordSpanningAcrossLinesWithApostrophe: string | undefined =
      lastWordInLastItem && (lastWordInLastItem + firstWordInCurrentItem).replace('’', "'");
    const wordSpanningAcrossLinesWithoutPossessive: string | undefined =
      wordSpanningAcrossLinesWithApostrophe?.endsWith("'s")
        ? wordSpanningAcrossLinesWithApostrophe.slice(0, -2)
        : undefined;
    const wordSpanningAcrossLinesWithApostropheIsWord: boolean =
      (wordSpanningAcrossLinesWithApostrophe != undefined &&
        englishWords.check(wordSpanningAcrossLinesWithApostrophe.toLowerCase())) ||
      (wordSpanningAcrossLinesWithoutPossessive != undefined &&
        englishWords.check(wordSpanningAcrossLinesWithoutPossessive));

    const bothAreWords = lastWordInLastItemIsWord && firstWordInCurrentItemIsWord;

    const lineBrokeAHyphenatedWord = bothAreWords && hyphenBetween;
    const lineBrokeANonHyphenatedWord = wordSpanningAcrossLinesIsWord || wordSpanningAcrossLinesWithApostropheIsWord;

    if (lineBrokeANonHyphenatedWord) {
      lines[i].item.continuationOfPreviousLine = true;
    } else if (lineBrokeAHyphenatedWord) {
      lines[i].item.continuationOfPreviousLine = 'keep hyphen';
    } else {
      lines[i].item.continuationOfPreviousLine = false;
    }

    last = current;
  }
}

function findFootnoteSymbol(s: string): string | undefined {
  const symbolList = ['*'];
  return symbolList.find((symbol) => s.at(0) == symbol);
}

// Marks lines that contain or reference footnotes in place
function markFootnotes(lines: BlockOf<MarkedLine>[]) {
  // We keep the original indices so we can modify the array in place
  const linesMarkedWithIndices = lines.map((line, lineIndexOverall) => ({ lineIndexOverall, ...line }));

  const pages = Map.groupBy(linesMarkedWithIndices, (line) => line.pageIndex);
  pages.forEach((linesInPage) => {
    const footnotes: { footnote: LineKind.Footnote; lineIndex: number }[] = [];

    for (let i = linesInPage.length - 1; i >= 0; i--) {
      if (linesInPage[i].item.kind == 'page number') continue;

      const firstItemInLine = linesInPage[i].item.contents[0];
      const foundSymbol = findFootnoteSymbol(firstItemInLine.str);
      if (foundSymbol == undefined || footnotes.some(({ footnote }) => foundSymbol == footnote.symbol)) continue;

      const indexOverall = linesInPage[i].lineIndexOverall;

      const footnote: LineKind.Footnote = {
        kind: 'footnote',
        symbol: foundSymbol,
      };

      footnotes.push({ footnote, lineIndex: indexOverall });
      // Mark the line as a footnote
      lines[indexOverall].item = {
        ...lines[indexOverall].item,
        ...footnote,
      };
    }
  });
}

// Marks indented lines in place
function markIndents(lines: BlockOf<MarkedLine>[], italicFontNames: string[]) {
  // We keep the original indices so we can modify the array in place
  const linesMarkedWithIndices = lines.map((line, lineIndexOverall) => ({ lineIndexOverall, ...line }));

  const pages = Map.groupBy(linesMarkedWithIndices, (line) => line.pageIndex);

  pages.forEach((pageLines) => {
    const linesMinusSkipped = pageLines.filter(({ item }) => item.kind == 'normal');
    if (linesMinusSkipped.length == 0) return;

    // Coalesce lines on a page by the nearest quarter of an x value
    const linesGroupedByPosition = Map.groupBy(
      linesMinusSkipped.map(({ position, lineIndexOverall }, indexOnPage) => ({
        x: Math.round(position.x * 4) / 4,
        lineIndexOverall,
        indexOnPage,
      })),
      ({ x }) => x,
    );

    const linesSortedByAscendingXValue = Array.from(linesGroupedByPosition).sort((a, b) => a[0] - b[0]);
    const baselineXValue = linesSortedByAscendingXValue[0][0];

    // skip the first entry with slice(1) because that's (likely) the baseline
    linesSortedByAscendingXValue
      .map(([x, linesOnPage], i) => ({ x, isBaseline: i == 0, linesOnPage }))
      .forEach(({ x, linesOnPage, isBaseline }) =>
        linesOnPage.forEach(({ lineIndexOverall }) => {
          function isCentered(indexOverall: number): boolean {
            // rough heuristic, many false positives
            function italicizedOrPunctuationOrNumbers(line: BlockOf<MarkedLine>): boolean {
              return (
                (line.item.kind === 'normal' || line.item.kind === 'indented') &&
                line.item.contents
                  .map(({ str, fontName }) => {
                    const isPunctuationOrNumbers = /^[0-9., “”’]+$/.test(str);
                    const isItalic = italicFontNames.includes(fontName);

                    return isPunctuationOrNumbers || isItalic;
                  })
                  .every((x) => x)
              );
            }

            const thisLineAndBefore = lines.slice(0, indexOverall + 1);
            const lastTitleIndex = thisLineAndBefore.findLastIndex((i) => i.item.kind === 'title', thisLineAndBefore);
            const betweenTitleAndThisLine = thisLineAndBefore.slice(lastTitleIndex + 1);

            return betweenTitleAndThisLine.every(italicizedOrPunctuationOrNumbers);
          }

          const textIsCentered = isCentered(lineIndexOverall);

          if (textIsCentered || !isBaseline)
            if (lines.at(lineIndexOverall - 1)?.item.kind !== 'big letter')
              lines[lineIndexOverall].item = {
                ...lines[lineIndexOverall].item,
                kind: 'indented',
                centered: textIsCentered,
                indentLevel: Math.round((x - baselineXValue) / 6),
              };
        }),
      );
  });
}

// Marks big letters, titles, chapters, and page numbers, but not paragraphs or footnotes.
// Marks in place.
function markLines(lines: BlockOf<MarkedLine>[]) {
  let context: MarkingContext = {
    mostRecentListNumbers: [],
    mostRecentListId: 0,
  };

  for (let i = 0; i < lines.length; i++) {
    const [marked, newContext] = markLine(lines[i].item, context);

    lines[i].item = marked;
    context = newContext;
  }
}

type MarkingContext = {
  mostRecentListNumbers: number[];
  mostRecentListId: number;
};

// Marks big letters, titles, chapters, and page numbers, but not paragraphs
function markLine(line: MarkedLine, context: MarkingContext): [MarkedLine, MarkingContext] {
  const firstItem = line.contents.at(0);
  const lineInPlainText = line.contents
    .map((item) => item.str)
    .reduce((p, n) => `${p} ${n}`)
    .trim();

  const titleMatches = lineInPlainText.match(/^[ivx0-9]* *(?<title>(?:[(A-Z’.,?!)]+ +)*[(A-Z’.,?!)]+) *\*?[ivx0-9]*$/);
  const title =
    lineInPlainText === 'The Twelve Traditions'
      ? 'THE TWELVE TRADITIONS'
      : lineInPlainText === '( The Long Form )'
        ? '( THE LONG FORM )'
        : titleMatches?.groups?.title;

  const chapterMatches = lineInPlainText.match(/^Chapter +(?<chapter>[0-9]*)$/);
  const chapter = chapterMatches?.groups?.chapter;

  const pageNumberMatches = lineInPlainText.match(/^(?<page>[ivx0-9]*)$/);
  const page = pageNumberMatches?.groups?.page;

  const listMatches = lineInPlainText.match(
    /^(?<listNumberAndPunctuation>\((?<listNumber>[a-c])|(?<listNumber>^[ivxlcIVXLC]+||[0-9][0-9]?|Zero|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve))\b ?(?<post1>[).—]) ?(?<post2>[).—]?) *(?<afterListNumber>.*)$/u,
  );
  const post1 = listMatches?.groups?.post1 ?? '';
  const post2 = listMatches?.groups?.post2 ?? '';
  const wholeListNumber = (listMatches?.groups?.listNumberAndPunctuation ?? '') + post1 + post2;
  const listNumberStr = listMatches?.groups?.listNumber;
  const listNumber = parseListNumberOrLetter(listNumberStr);
  const restOfLine = listMatches?.groups?.afterListNumber;

  const lastListNumber = context.mostRecentListNumbers.at(-1);
  const lastListId = context.mostRecentListId;
  let listId: number | undefined = undefined;

  const storyNumberMatches = lineInPlainText.match(/^ *\( *(?<storyNumber>[0-9]+) *\) *$/);
  const storyNumber = storyNumberMatches?.groups?.storyNumber;

  if (listNumber != undefined && page == undefined) {
    if (lastListNumber == undefined || lastListNumber < listNumber) {
      listId = context.mostRecentListId;
      context.mostRecentListNumbers.push(listNumber);
    } else {
      listId = lastListId + 1;
      context = { mostRecentListNumbers: [listNumber], mostRecentListId: listId };
    }
  }

  let output: MarkedLine;

  if (firstItem != undefined && firstItem.height > 20)
    output = {
      ...line,
      kind: 'big letter',
    };
  else if (title && titles[title.toUpperCase()])
    output = {
      ...line,
      kind: 'title',
      title: titles[title.toUpperCase()],
    };
  else if (chapter)
    output = {
      ...line,
      kind: 'chapter',
      chapter: Number(chapter),
    };
  else if (page)
    output = {
      ...line,
      kind: 'page number',
      page: Number(page),
    };
  else if (
    !line.continuationOfPreviousLine &&
    wholeListNumber !== undefined &&
    listNumber !== undefined &&
    listNumberStr !== undefined &&
    restOfLine !== undefined &&
    listId !== undefined
  )
    output = {
      ...line,
      kind: 'list item',
      number: [wholeListNumber, listNumber],
      listId,
      restOfLine,
    };
  else if (storyNumber !== undefined)
    output = {
      ...line,
      kind: 'story number',
      storyNumber: Number(storyNumber),
    };
  else
    // TODO: Rest
    output = line;

  return [output, context];
}

function normalizeText(toFix: string): string {
  toFix = toFix
    // why did they do this
    .replaceAll(/’’/g, '”')
    // I do not care for the dots personally. style choice
    .replaceAll(/A\. *A\./g, 'AA')
    .replaceAll(/AA ([A-Z])/g, 'AA. $1')
    // spaces are nice
    .replaceAll(/([\w\p{P}])—/gu, '$1 —')
    .replaceAll(/—([\w\p{P}])/gu, '— $1')
    .replaceAll(/ \. \. \./g, '...')
    .replaceAll('1⁄2', '1/2')
    // These ones are needed because the second and third word in a chapter not being
    // capitalized (the font looks capital, but the text isn't)
    .replaceAll(/\bi\b/g, 'I')
    .replaceAll('sunday', 'Sunday')
    .replaceAll('african-american', 'African-American');

  return toFix;
}

main();
