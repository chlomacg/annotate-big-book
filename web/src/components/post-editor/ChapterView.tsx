import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Block, Chapter, Layout, Word } from '@/lib/post-editor/bookModel';
import { formatPage } from '@/lib/post-editor/pages';
import type { Range } from '@/lib/post-editor/quote';
import { CenteredParagraph, Footnote, List, ListItem, Paragraph, Title, Unquotable } from './bookItems';

type Props = {
  chapter: Chapter;
  selected: Range[];
  focus: Range | null; // search match to scroll to
  onAdd?: (range: Range) => void;
  onRemove?: (range: Range) => void;
  /** Show the passages without letting them be changed. `focus` is then drawn as the current passage. */
  readOnly?: boolean;
};

/** Click a first word, then a last word. Click a highlighted word to remove that passage. */
export function ChapterView({ chapter, selected, focus, onAdd, onRemove, readOnly = false }: Props) {
  const [anchor, setAnchor] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [cursor, setCursor] = useState(focus?.[0] ?? 0);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focus) container.current?.querySelector(`[data-word="${focus[0]}"]`)?.scrollIntoView({ block: 'center' });
  }, [focus]);

  // Latest state for the stable callback below, so memoized blocks stay memoized.
  const latest = useRef({ anchor, selected, onAdd, onRemove });
  useEffect(() => {
    latest.current = { anchor, selected, onAdd, onRemove };
  });

  const pick = useCallback(
    (index: number) => {
      const { anchor, selected, onAdd, onRemove } = latest.current;
      setCursor(index);
      // Footnotes are numbered after the body, so a passage can't join the two.
      if (anchor !== null && anchor < chapter.bodyLength === index < chapter.bodyLength) {
        onAdd?.([Math.min(anchor, index), Math.max(anchor, index)]);
        setAnchor(null);
        return;
      }
      const existing = anchor === null && selected.find(([a, b]) => index >= a && index <= b);
      if (existing) onRemove?.(existing);
      else {
        setAnchor(index);
        setHover(index); // drop the previous passage's hover position
      }
    },
    [chapter],
  );

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && anchor !== null) {
      event.preventDefault();
      event.stopPropagation();
      setAnchor(null);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(cursor);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = Math.max(0, Math.min(chapter.words.length - 1, cursor + (event.key === 'ArrowRight' ? 1 : -1)));
      setCursor(next);
      setHover(next);
      container.current?.querySelector<HTMLElement>(`[data-word="${next}"]`)?.focus();
    }
  };

  const end =
    anchor !== null && hover !== null && anchor < chapter.bodyLength === hover < chapter.bodyLength ? hover : anchor;
  const pending: Range | null = anchor === null ? null : [Math.min(anchor, end!), Math.max(anchor, end!)];

  const words = (block: Block, footnote = false) => (
    <Words
      key={block.start}
      block={block}
      words={chapter.words}
      footnote={footnote}
      readOnly={readOnly}
      selected={clip(selected, block)}
      pending={clip(pending ? [pending] : [], block)}
      match={clip(focus ? [focus] : [], block)}
      cursor={cursor >= block.start && cursor <= block.end ? cursor : -1}
      tabStart={block.start === 0}
      onPick={pick}
      onHover={anchor === null ? undefined : setHover}
    />
  );

  const draw = (item: Layout, i: number) => {
    switch (item.kind) {
      case 'title':
        return <Title key={i}>{item.text}</Title>;
      case 'paragraph':
        return (
          <Paragraph key={i} className={item.className}>
            {words(item.block)}
          </Paragraph>
        );
      case 'list':
        return (
          <List key={i} style={item.listStyle}>
            {item.items.map((block, j) => (
              <ListItem key={j}>{words(block)}</ListItem>
            ))}
          </List>
        );
      case 'centered':
        return (
          <div key={i} className="mb-4 flex flex-col gap-1">
            {item.lines.map((line, j) => (
              <CenteredParagraph key={j} indent={line.indent}>
                {words(line.block)}
              </CenteredParagraph>
            ))}
          </div>
        );
      case 'footnote':
        return (
          <Footnote key={i} symbol={item.symbol}>
            {words(item.block, true)}
          </Footnote>
        );
      case 'resentments table':
        return <Unquotable key={i} label="Resentments table" />;
      case 'tombstone doggerel':
        return <Unquotable key={i} label="Tombstone doggerel" />;
    }
  };

  return (
    <div
      ref={container}
      onKeyDown={readOnly ? undefined : onKeyDown}
      className="mx-auto max-w-2xl font-serif text-lg leading-8 text-pretty wrap-anywhere hyphens-auto lg:wrap-normal"
    >
      {!chapter.layout.some((item) => item.kind === 'title') && <Title>{chapter.title}</Title>}
      {chapter.layout.map(draw)}
    </div>
  );
}

/** Encodes the parts of `ranges` inside `block` as a string, which memo can compare cheaply. */
const clip = (ranges: Range[], block: Block) =>
  ranges
    .filter(([a, b]) => b >= block.start && a <= block.end)
    .map(([a, b]) => `${Math.max(a, block.start)}-${Math.min(b, block.end)}`)
    .join(',');

const within = (encoded: string, i: number) =>
  encoded !== '' &&
  encoded.split(',').some((r) => {
    const [a, b] = r.split('-').map(Number);
    return i >= a && i <= b;
  });

type WordsProps = {
  block: Block;
  words: Word[];
  footnote: boolean;
  readOnly: boolean;
  selected: string;
  pending: string;
  match: string;
  cursor: number;
  tabStart: boolean;
  onPick: (index: number) => void;
  onHover?: (index: number) => void;
};

const Words = memo(function Words(props: WordsProps) {
  const { block, words, footnote, readOnly, selected, pending, match, cursor, tabStart, onPick, onHover } = props;
  return words.slice(block.start, block.end + 1).map((word, offset) => {
    const i = block.start + offset;
    const isSelected = within(selected, i);
    const isCurrent = readOnly && within(match, i);
    const tone = within(pending, i)
      ? 'bg-primary/65'
      : isCurrent
        ? 'bg-primary text-primary-foreground'
        : readOnly
          ? isSelected
            ? 'bg-primary/25'
            : ''
          : isSelected
            ? 'bg-primary text-primary-foreground'
            : within(match, i)
              ? 'underline decoration-primary decoration-2 underline-offset-4'
              : 'hover:bg-secondary';
    // Keep the space highlighted between two highlighted words.
    const space =
      within(pending, i) && within(pending, i + 1)
        ? 'bg-primary/25'
        : isCurrent && within(match, i + 1)
          ? 'bg-primary'
          : isSelected && within(selected, i + 1)
            ? readOnly
              ? 'bg-primary/25'
              : 'bg-primary'
            : '';
    const newPage = word.page !== null && (i === 0 || words[i - 1].page !== word.page);
    return (
      <span key={i}>
        {newPage && !footnote && (
          <span className="mr-2 rounded bg-muted px-1.5 font-sans text-xs whitespace-nowrap text-muted-foreground select-none">
            p. {formatPage(word.page!)}
          </span>
        )}
        <span
          data-word={i}
          className={readOnly ? tone : `cursor-pointer ${tone}`}
          {...(!readOnly && {
            role: 'button',
            'aria-pressed': isSelected,
            tabIndex: cursor === i || (cursor === -1 && tabStart && offset === 0) ? 0 : -1,
            onClick: () => onPick(i),
            onMouseEnter: onHover && (() => onHover(i)),
          })}
        >
          {word.runs.map((run, r) => (run.italic ? <em key={r}>{run.text}</em> : run.text))}
        </span>
        {word.marker && <sup className="text-muted-foreground select-none">{word.marker}</sup>}
        <span className={space}> </span>
      </span>
    );
  });
});
