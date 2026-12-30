import { type ChapterId } from '../../../src/lib/utils';

export type Parsed =
  Chapter | Title | Footnote | Paragraph | CenteredText | List | ResentmentsTable | TombstoneDoggerel;

export type Chapter = {
  kind: 'chapter';
  text: string;
};
export type Title = {
  kind: 'title';
  text: string;
};
export type Footnote = {
  kind: 'footnote';
  symbol: string;
  pageIndex: number;
  body: ParagraphBody;
};
export type Paragraph = {
  kind: 'paragraph';
  indentLevel: number;
  baseline?: number;
  singleLine: boolean;
  body: ParagraphBody;
};
export type CenteredText = {
  kind: 'centered';
  lines: CenteredParagraph[];
};
export type List = {
  kind: 'list';
  listStyle: 'decimal' | 'alpha-parentheses' | '[upper-roman]' | '[lower-roman]';
  items: ParagraphBody[];
};
export type ResentmentsTable = {
  kind: 'resentments table';
};
export type TombstoneDoggerel = {
  kind: 'tombstone doggerel';
};

export type ParagraphBody = ParagraphBodyItem[];
export type ParagraphBodyItem = BodyText | FootnoteReference | LineBreak | PageBreak;
export type LineBreak = { kind: 'linebreak' };
export type PageBreak = { kind: 'pagebreak'; newPage: number };
export type BodyText = {
  kind: 'text';
  text: string;
  style: Styles;
  spaceBefore: ' ' | '';
  wordRange: [number, number];
};
export type FootnoteReference = {
  kind: 'footnote reference';
  symbol: string;
  pageOfReferencedFootnote: number;
};

export type CenteredParagraph = {
  indent: number;
  baseline?: number;
  body: ParagraphBody;
};

export type Styles = {
  italicized: boolean;
};
export const plainStyle: Styles = { italicized: false };

/* ---------- JSON serialization types ---------- */

export type SectionItemJson =
  | { kind: 'title'; text: string; wordCount: number }
  | { kind: 'chapter'; text: string; wordCount: number }
  | { kind: 'centered'; lines: CenteredParagraph[]; wordCount: number }
  | { kind: 'footnote'; symbol: string; pageIndex: number; body: ParagraphBody; wordCount: number }
  | {
      kind: 'paragraph';
      className: string; // pre-computed tailwind classes
      indentLevel: number;
      baseline?: number;
      singleLine: boolean;
      body: ParagraphBody;
      wordCount: number;
    }
  | { kind: 'list'; listStyle: List['listStyle']; items: ParagraphBody[]; wordCount: number }
  | { kind: 'resentments table'; wordCount: number }
  | { kind: 'tombstone doggerel'; wordCount: number };

export type SectionJson = {
  title: string;
  chapterId: ChapterId;
  items: SectionItemJson[];
  cumulativeWordCounts: number[];
};

export type BookJson = {
  sections: SectionJson[];
};
