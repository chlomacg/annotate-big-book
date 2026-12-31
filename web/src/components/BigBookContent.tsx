import { ListItem } from './book-reader/ListItem';
import { List } from './book-reader/List';
import { CenteredParagraph } from './book-reader/CenteredParagraph';
import { Chapter } from './book-reader/Chapter';
import { Footnote } from './book-reader/Footnote';
import { Paragraph } from './book-reader/Paragraph';
import { ResentmentsTable } from './book-reader/ResentmentsTable';
import { Title } from './book-reader/Title';
import { TombstoneDoggerel } from './book-reader/TombstoneDoggerel';

import bookJsonRaw from '@/bigBook.json';
import type { BookJson, SectionJson, SectionItemJson, ParagraphBody } from '../../books/scripts/lib/parsedText';
import type { ChapterId } from '@/lib/utils';
import { Fragment } from 'react/jsx-runtime';
import { PageMark } from './book-reader/PageMark';
import { withPageMarks } from '@/lib/readerPages';

const bookJson = withPageMarks(bookJsonRaw as unknown as BookJson);

export function BigBookContent() {
  return (
    <div className="bg-background">
      <div className="flex h-[85vh] w-full bg-background z-60">
        <h1 className="m-auto md:text-6xl text-5xl font-black font-serif text-center">ALCOHOLICS ANONYMOUS</h1>
      </div>
      <div className="md:max-w-2xl max-w-lg md:px-10 px-4 mx-auto mb-12 lg:wrap-normal wrap-anywhere text-pretty hyphens-auto">
        {bookJson.sections.map((section, i) => (
          <Section key={i} section={section} />
        ))}
      </div>
    </div>
  );
}

/* ---------- index assignment (replicates paragraphIndex++ semantics) ---------- */

type IndexedItem = {
  item: SectionItemJson;
  index: number | null; // for paragraph / footnote / table / doggerel
  listIndices: number[] | null; // for lists: one index per list item
};

function assignIndices(items: SectionItemJson[]): IndexedItem[] {
  let index = 0;
  return items.map((item) => {
    if (item.kind === 'list') {
      const listIndices: number[] = [];
      for (let i = 0; i < item.items.length; i++) listIndices.push(index++);
      return { item, index: null, listIndices };
    }
    if (item.kind === 'title' || item.kind === 'chapter' || item.kind === 'centered') {
      return { item, index: null, listIndices: null };
    }
    return { item, index: index++, listIndices: null };
  });
}

function Section({ section }: { section: SectionJson }) {
  const indexed = assignIndices(section.items);
  return (
    <Chapter id={section.chapterId}>
      {indexed.map(({ item, index, listIndices }, i) => (
        <Item key={i} item={item} index={index} listIndices={listIndices} chapterId={section.chapterId} />
      ))}
    </Chapter>
  );
}

function Item({
  item,
  index,
  listIndices,
  chapterId,
}: {
  item: SectionItemJson;
  index: number | null;
  listIndices: number[] | null;
  chapterId: ChapterId;
}) {
  switch (item.kind) {
    case 'title':
      return <Title title={item.text} chapterId={chapterId} />;
    case 'chapter':
      return null; // original emitted an empty string
    case 'centered':
      return (
        <div className="flex flex-col gap-1">
          {item.lines.map((ps, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              <CenteredParagraph>{renderBody(ps.body)}</CenteredParagraph>
            </Fragment>
          ))}
        </div>
      );
    case 'footnote':
      return (
        <Footnote symbol={item.symbol} index={index!}>
          {renderBody(item.body)}
        </Footnote>
      );
    case 'tombstone doggerel':
      return <TombstoneDoggerel index={index!} />;
    case 'resentments table':
      return <ResentmentsTable index={index!} />;
    case 'paragraph':
      return (
        <Paragraph className={item.className} index={index!}>
          {renderBody(item.body)}
        </Paragraph>
      );
    case 'list':
      return (
        <List style={item.listStyle}>
          {item.items.map((listItem, i) => (
            <ListItem key={i} index={listIndices![i]}>
              {renderBody(listItem)}
            </ListItem>
          ))}
        </List>
      );
  }
}

function renderBody(body: ParagraphBody): React.ReactNode {
  return body.map((item, i) => {
    switch (item.kind) {
      case 'text':
        return (
          <Fragment key={i}>
            {item.spaceBefore}
            {item.style.italicized ? <i className="font-italic">{item.text}</i> : item.text}
          </Fragment>
        );
      case 'footnote reference':
        return <Fragment key={i}>{item.symbol}</Fragment>;
      case 'linebreak':
        return <span key={i}></span>;
      case 'pagebreak':
        return <PageMark key={i} page={item.newPage} />;
    }
  });
}
