import {
  defineAnnotation,
  defineBlockObject,
  defineDecorator,
  defineSchema,
  defineTextBlock,
  EditorProvider,
  PortableTextEditable,
  useEditor,
  useEditorSelector,
  keyGenerator,
  type BlockObjectRenderProps,
  type TextBlockRenderProps,
  type Editor,
  type EditorSelection,
  type PortableTextBlock,
} from '@portabletext/editor';
import { defineBehavior, execute, forward, raise } from '@portabletext/editor/behaviors';
import { BehaviorPlugin, NodePlugin } from '@portabletext/editor/plugins';
import * as selectors from '@portabletext/editor/selectors';
import { createContext, useContext, useEffect, useId, useState } from 'react';
import { Heading, Bold, IndentDecrease, IndentIncrease, Italic, Link, Quote, Underline } from 'lucide-react';
import { closeThen } from '@/lib/closeThen';
import { indentStyle } from '@/lib/post-editor/indent';
import { trimPortableTextBlocks } from '@/lib/utils';
import { autoLink, cursorInBlock, rangeInBlock } from '@/lib/post-editor/autoLink';
import { findLinks } from '@/lib/post-editor/link';
import { LIMITS } from '@/lib/post-editor/limits';
import { LIST_NAMES, LIST_TAB, listNumber, listStartedBy, listStyleType } from '@/lib/post-editor/list';
import {
  CUSTOM_QUOTE_TYPE,
  LINK_TYPE,
  QUOTE_TYPE,
  resolveQuote,
  toSubmission,
  type CustomQuoteRef,
  type QuoteRef,
} from '@/lib/post-editor/post';
import { CustomQuote } from './CustomQuote';
import { CustomQuoteDialog, LinkDialog } from './InsertDialogs';
import { QuotePicker } from './QuotePicker';
import { toast } from '../ui/toast';
import { QuoteText } from './QuoteText';

import { books } from '@/lib/post-editor/books';

const POST_DRAFT_KEY = 'quote-post-draft';

const schemaDefinition = defineSchema({
  block: { fields: [{ name: 'indent', type: 'number' }] },
  styles: [{ name: 'normal' }, { name: 'h2' }],
  lists: LIST_NAMES.map((name) => ({ name })),
  // The editor's own Ctrl/Cmd+B, I and U go by these names.
  decorators: [{ name: 'strong' }, { name: 'em' }, { name: 'underline' }],
  annotations: [{ name: LINK_TYPE, fields: [{ name: 'href', type: 'string' }] }],
  blockObjects: [
    {
      name: QUOTE_TYPE,
      fields: [
        { name: 'bookId', type: 'string' },
        { name: 'chapterId', type: 'string' },
        { name: 'ranges', type: 'string' },
      ],
    },
    {
      name: CUSTOM_QUOTE_TYPE,
      fields: [
        { name: 'text', type: 'string' },
        { name: 'source', type: 'string' },
      ],
    },
  ],
});

type Path = BlockObjectRenderProps['path'];
/** The dialog that's open. A `path` means it's editing the quote there. */
type Target =
  | { kind: 'book'; path?: Path; initial?: QuoteRef }
  | { kind: 'custom'; path?: Path; initial?: CustomQuoteRef }
  | { kind: 'link'; at: EditorSelection; href?: string };
const OpenPicker = createContext<(target: Target) => void>(() => {});

function RemoveButton({ path }: { path: Path }) {
  const editor = useEditor();
  return (
    <button
      type="button"
      className="underline"
      onClick={() => {
        editor.send({ type: 'delete.block', at: path as never });
        editor.send({ type: 'focus' });
      }}
    >
      Remove
    </button>
  );
}

function CustomQuoteBlock({ attributes, children, node, path, selected }: BlockObjectRenderProps) {
  const openDialog = useContext(OpenPicker);
  const quote = node as unknown as CustomQuoteRef;
  return (
    <div {...attributes}>
      {children}
      <div contentEditable={false} className={`rounded-r-lg select-none ${selected ? 'ring-2 ring-primary' : ''}`}>
        <CustomQuote
          value={quote}
          actions={
            <span className="flex gap-3 text-sm">
              <button
                type="button"
                className="underline"
                onClick={() => openDialog({ kind: 'custom', path, initial: quote })}
              >
                Edit
              </button>
              <RemoveButton path={path} />
            </span>
          }
        />
      </div>
    </div>
  );
}

function QuoteBlock({ attributes, children, node, path, selected }: BlockObjectRenderProps) {
  const openPicker = useContext(OpenPicker);
  const ref = node as unknown as QuoteRef;
  const quote = resolveQuote(books, ref);
  return (
    <div {...attributes}>
      {children}
      <figure
        contentEditable={false}
        className={`my-4 rounded-r-lg border-l-4 border-primary bg-muted px-4 py-3 select-none ${selected ? 'ring-2 ring-primary' : ''}`}
      >
        <blockquote className="font-serif text-lg">
          {quote ? (
            <>
              “<QuoteText quote={quote} />”
            </>
          ) : (
            'This quote points to text that isn’t in this copy of the book. Remove it and add it again.'
          )}
        </blockquote>
        <figcaption className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="flex-1">{quote?.citation}</span>
          <button type="button" className="underline" onClick={() => openPicker({ kind: 'book', path, initial: ref })}>
            Edit
          </button>
          <RemoveButton path={path} />
        </figcaption>
      </figure>
    </div>
  );
}

/** One item of a list. The editor keeps items side by side, so each is a list of its own that's told its number. */
function ListItem({ attributes, children, node }: TextBlockRenderProps) {
  const number = useEditorSelector(useEditor(), (snapshot) => listNumber(snapshot.context.value, node._key));
  return (
    <ol
      {...attributes}
      className={`mb-2 ${node.style === 'h2' ? 'text-2xl font-bold' : ''}`}
      style={{ listStyleType: listStyleType(node.listItem), paddingLeft: `${(node.level ?? 1) * LIST_TAB}rem` }}
    >
      <li value={number} className="pl-3">
        {children}
      </li>
    </ol>
  );
}

// Kept at module scope so NodePlugin doesn't re-register on every render.
const nodes = [
  defineTextBlock({
    type: 'block',
    render: (props) => {
      const { attributes, children, node } = props;
      if (node.listItem) return <ListItem {...props} />;
      return node.style === 'h2' ? (
        <h2 {...attributes} className="mt-4 mb-2 text-2xl font-bold" style={indentStyle(node)}>
          {children}
        </h2>
      ) : (
        <p {...attributes} className="mb-3" style={indentStyle(node)}>
          {children}
        </p>
      );
    },
  }),
  defineDecorator({ type: 'strong', render: ({ children }) => <strong>{children}</strong> }),
  defineDecorator({ type: 'em', render: ({ children }) => <em>{children}</em> }),
  defineDecorator({ type: 'underline', render: ({ children }) => <u>{children}</u> }),
  defineAnnotation({
    type: LINK_TYPE,
    render: ({ annotation, children }) => (
      <span className="text-primary underline" title={String((annotation as { href?: unknown }).href ?? '')}>
        {children}
      </span>
    ),
  }),
  defineBlockObject({ type: CUSTOM_QUOTE_TYPE, render: (props) => <CustomQuoteBlock {...props} /> }),
  defineBlockObject({ type: QUOTE_TYPE, render: (props) => <QuoteBlock {...props} /> }),
];

const behaviors = [
  // Pasting an address over selected words links them. Over another address, it replaces it as usual.
  defineBehavior({
    on: 'clipboard.paste',
    guard: ({ snapshot, event }) => {
      const selected = selectors.getSelectionText(snapshot).trim();
      if (!selected || selectors.isSelectionCollapsed(snapshot)) return false;
      const pasted = event.originEvent.dataTransfer.getData('text/plain').trim();
      const isAddress = (text: string) => findLinks(text)[0]?.text === text;
      return isAddress(pasted) && !isAddress(selected) ? { href: findLinks(pasted)[0].href } : false;
    },
    actions: [(_, { href }) => [raise({ type: 'annotation.add', annotation: { name: LINK_TYPE, value: { href } } })]],
  }),
  // Two dashes typed in a row become an em dash, except in a web address. Undo brings them back.
  defineBehavior({
    on: 'insert.text',
    guard: ({ snapshot, event }) => {
      if (event.text !== '-' || !selectors.isSelectionCollapsed(snapshot)) return false;
      const before = selectors.getBlockTextBefore(snapshot);
      if (!before.endsWith('-')) return false;
      const word = before.match(/\S*$/)![0];
      return !findLinks(word).some(({ end }) => end === word.length);
    },
    actions: [
      ({ event }) => [forward(event)],
      ({ snapshot }) => {
        const block = selectors.getFocusTextBlock(snapshot)?.node as Parameters<typeof cursorInBlock>[0] | undefined;
        const end = block ? cursorInBlock(block, snapshot.context.selection) : null;
        const dashes = block && end !== null && rangeInBlock(block, end - 2, end);
        if (!dashes) return [];
        // Added before the dashes go, so it takes on their formatting.
        return [raise({ type: 'insert.text', text: '—' }), raise({ type: 'delete', at: dashes })];
      },
    ],
  }),
  // "1. ", "a) ", "i. " and the like at the start of a line begin a list. Undo brings the typed text back.
  defineBehavior({
    on: 'insert.text',
    guard: ({ snapshot, event }) => {
      if (event.text !== ' ' || !selectors.isSelectionCollapsed(snapshot)) return false;
      if (selectors.getFocusTextBlock(snapshot)?.node.style !== 'normal') return false;
      const listItem = listStartedBy(selectors.getBlockTextBefore(snapshot));
      return listItem ? { listItem } : false;
    },
    actions: [
      ({ event }) => [forward(event)],
      ({ snapshot }, { listItem }) => {
        const block = selectors.getFocusTextBlock(snapshot);
        if (!block) return [];
        const node = block.node as Parameters<typeof cursorInBlock>[0];
        const end = cursorInBlock(node, snapshot.context.selection);
        const marker = end !== null && rangeInBlock(node, 0, end);
        if (!marker) return [];
        return [
          raise({ type: 'delete', at: marker }),
          raise({ type: 'block.unset', at: block.path, props: ['indent'] }),
          raise({ type: 'block.set', at: block.path, props: { listItem, level: block.node.level ?? 1 } }),
        ];
      },
    ],
  }),
  // Backspace at the start of an indented line takes it out one level.
  defineBehavior({
    on: 'delete.backward',
    guard: ({ snapshot }) => {
      const block = selectors.getFocusTextBlock(snapshot);
      if (!block || !selectors.isSelectionCollapsed(snapshot)) return false;
      const indent = Number((block.node as { indent?: number }).indent ?? 0);
      return indent > 0 && selectors.isAtTheStartOfBlock(block)(snapshot) ? { path: block.path, indent } : false;
    },
    actions: [
      (_, { path, indent }) => [
        indent > 1
          ? raise({ type: 'block.set', at: path, props: { indent: indent - 1 } })
          : raise({ type: 'block.unset', at: path, props: ['indent'] }),
      ],
    ],
  }),
  // Backspace on an empty first line removes it. Without this, phones (which have no
  // forward-delete key) can't get rid of an empty line above a quote.
  defineBehavior({
    on: 'delete.backward',
    guard: ({ snapshot }) => {
      const block = selectors.getFocusTextBlock(snapshot);
      if (!block || !selectors.isSelectionCollapsed(snapshot)) return false;
      if (block.node.listItem) return false; // it leaves the list first
      const { value } = snapshot.context;
      const empty = block.node.children.length === 1 && block.node.children[0].text === '';
      return empty && value.length > 1 && value[0]._key === block.node._key ? { path: block.path } : false;
    },
    actions: [(_, { path }) => [execute({ type: 'delete.block', at: path })]],
  }),
  // A new line stays at the indent level of the one above it.
  defineBehavior({
    on: 'insert.break',
    guard: ({ snapshot }) => {
      const indent = (selectors.getFocusTextBlock(snapshot)?.node as { indent?: number } | undefined)?.indent;
      return indent ? { indent } : false;
    },
    actions: [
      ({ event }) => [forward(event)],
      ({ snapshot }, { indent }) => {
        const block = selectors.getFocusTextBlock(snapshot);
        return block ? [raise({ type: 'block.set', at: block.path, props: { indent } })] : [];
      },
    ],
  }),
];

const buttonClass =
  'rounded-md px-1.5 sm:px-3 py-1.5 text-sm hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground';

function ToggleButton({
  kind,
  name,
  label,
  children = label,
}: {
  kind: 'decorator' | 'style';
  name: string;
  label: string;
  /** An icon to show instead of the label. */
  children?: React.ReactNode;
}) {
  const editor = useEditor();
  const active = useEditorSelector(
    editor,
    kind === 'style' ? selectors.isActiveStyle(name) : selectors.isActiveDecorator(name),
  );
  return (
    <button
      type="button"
      className={buttonClass}
      aria-label={label}
      title={label}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        // A heading can't be in a list.
        const listItem = kind === 'style' && selectors.getActiveListItem(editor.getSnapshot());
        if (listItem) editor.send({ type: 'list item.remove', listItem });
        editor.send(
          kind === 'style' ? { type: 'style.toggle', style: name } : { type: 'decorator.toggle', decorator: name },
        );
        editor.send({ type: 'focus' });
      }}
    >
      {children}
    </button>
  );
}

/** Moves every selected text block one level in (+1) or out (-1). List items stay in a list. */
function changeIndent(editor: Editor, delta: 1 | -1) {
  for (const { node, path } of selectors.getSelectedTextBlocks(editor.getSnapshot())) {
    if (node.listItem) {
      const level = node.level ?? 1;
      const next = Math.max(1, Math.min(LIMITS.listLevel, level + delta));
      if (next !== level) editor.send({ type: 'block.set', at: path, props: { level: next } });
      continue;
    }
    const level = Number((node as { indent?: number }).indent ?? 0);
    const next = Math.max(0, Math.min(LIMITS.indent, level + delta));
    if (next === level) continue;
    if (next === 0) editor.send({ type: 'block.unset', at: path, props: ['indent'] });
    else editor.send({ type: 'block.set', at: path, props: { indent: next } });
  }
}

function IndentButton({ delta, label, children }: { delta: 1 | -1; label: string; children: React.ReactNode }) {
  const editor = useEditor();
  return (
    <button
      type="button"
      className={buttonClass}
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        editor.send({ type: 'focus' });
        changeIndent(editor, delta);
      }}
    >
      {children}
    </button>
  );
}

function LinkButton() {
  const editor = useEditor();
  const openDialog = useContext(OpenPicker);
  const active = useEditorSelector(editor, selectors.isActiveAnnotation(LINK_TYPE, { mode: 'partial' }));
  return (
    <button
      type="button"
      className={buttonClass}
      aria-label="Link"
      title="Link"
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        // Before reading the selection, because linking an address changes what it points into.
        autoLink(editor, { typing: false });
        const snapshot = editor.getSnapshot();
        const link = selectors.getActiveAnnotations(snapshot).find((a) => a._type === LINK_TYPE);
        openDialog({
          kind: 'link',
          at: snapshot.context.selection,
          href: link && String((link as { href?: unknown }).href ?? ''),
        });
      }}
    >
      <Link className="size-5" />
    </button>
  );
}

/** Links the text at `at`, changes the link the cursor is in, or adds `text` as a new link. */
function saveLink(editor: Editor, at: EditorSelection, href: string, text: string) {
  if (at) editor.send({ type: 'select', at });
  const snapshot = editor.getSnapshot();
  const annotation = { name: LINK_TYPE, value: { href } };
  if (selectors.isSelectionExpanded(snapshot)) {
    editor.send({ type: 'annotation.add', annotation });
    return;
  }

  const block = selectors.getFocusTextBlock(snapshot);
  const link = selectors.getActiveAnnotations(snapshot).find((a) => a._type === LINK_TYPE);
  if (block && link) {
    const markDefs = block.node.markDefs?.map((def) => (def._key === link._key ? { ...def, href } : def));
    editor.send({ type: 'block.set', at: block.path, props: { markDefs } });
    return;
  }

  if (!block) {
    // The cursor is on a quote, or was never in the editor.
    const children = [{ _type: 'span', _key: keyGenerator(), text: '', marks: [] }];
    editor.send({ type: 'insert.block', block: { _type: 'block', children }, placement: 'auto', select: 'end' });
  }
  // Offsets into the block's text, because an address in `text` may get linked, and split up, on its own.
  const before = editor.getSnapshot();
  const target = selectors.getFocusTextBlock(before)?.node;
  if (!target) return;
  const start = cursorInBlock(target as Parameters<typeof cursorInBlock>[0], before.context.selection);
  editor.send({ type: 'insert.text', text });
  const after = selectors.getFocusTextBlock(editor.getSnapshot())?.node;
  if (!after || start === null) return;
  const range = rangeInBlock(after as Parameters<typeof rangeInBlock>[0], start, start + text.length);
  if (range) editor.send({ type: 'annotation.add', annotation, at: range });
}

/** Keys that edit the text or move the cursor. */
const usesTheEditor = (e: React.KeyboardEvent) =>
  (e.key.length === 1 && !e.ctrlKey && !e.metaKey) ||
  /^(Arrow|Page|Home$|End$|Enter$|Backspace$|Delete$|Process$)/.test(e.key);

/**
 * The text area. Tab indents only once the person has typed or moved the cursor,
 * so someone tabbing through the page isn't caught here. Escape always leaves.
 */
function Editable({ placeholder, compact }: { placeholder: string; compact: boolean }) {
  const editor = useEditor();
  const [tabIndents, setTabIndents] = useState(false);
  const hintId = useId();
  const use = () => setTabIndents(true);

  return (
    <div
      onFocus={(e) => !e.currentTarget.contains(e.relatedTarget) && setTabIndents(false)}
      // The click that focuses the editor doesn't count; a later one moves the cursor.
      onPointerDown={(e) => e.currentTarget.contains(document.activeElement) && use()}
      onPaste={() => {
        use();
        setTimeout(() => autoLink(editor, { typing: false })); // once the pasted text is in
      }}
      onBlur={() => autoLink(editor, { typing: false })}
      onCut={use}
      onDrop={use}
      onKeyDownCapture={(e) => {
        const target = e.target as HTMLElement;
        if (!target.isContentEditable) return; // e.g. the buttons on a quote
        if (e.key === 'Escape') {
          e.preventDefault(); // also stops a surrounding drawer from closing
          e.stopPropagation();
          setTabIndents(false);
          target.blur();
        } else if (e.key === 'Tab') {
          if (e.ctrlKey || e.altKey || e.metaKey) return;
          // The editor itself would catch Tab in a list.
          if (!tabIndents) return e.stopPropagation();
          e.preventDefault();
          e.stopPropagation();
          changeIndent(editor, e.shiftKey ? -1 : 1);
        } else if (usesTheEditor(e)) {
          use();
        }
      }}
    >
      <PortableTextEditable
        aria-label="Post body"
        aria-describedby={hintId}
        className={`${compact ? 'min-h-32' : 'min-h-72'} p-4 outline-none focus:ring-2 focus:ring-inset focus:ring-primary/60`}
        renderPlaceholder={() => <span className="text-muted-foreground p-4">{placeholder}</span>}
      />
      <p id={hintId} className="border-t border-border px-4 py-1 text-xs text-muted-foreground">
        {tabIndents
          ? 'Tab indents, Shift+Tab outdents, Esc leaves the editor.'
          : 'Type or move the cursor to use Tab for indenting.'}
      </p>
    </div>
  );
}

/** Reports the live document. (`mutation` events are batched and can lag behind a reload.) */
function ValueListener({ onChange }: { onChange: (value: PortableTextBlock[]) => void }) {
  const value = useEditorSelector(useEditor(), (snapshot) => snapshot.context.value);
  useEffect(() => onChange(value), [value, onChange]);
  return null;
}

/** Links addresses as the cursor leaves them. Pasting and leaving the editor are handled in `Editable`. */
function AutoLink() {
  const editor = useEditor();
  const readOnly = useEditorSelector(editor, (snapshot) => snapshot.context.readOnly);
  const value = useEditorSelector(editor, (snapshot) => snapshot.context.value);
  const selection = useEditorSelector(editor, (snapshot) => snapshot.context.selection);
  useEffect(() => {
    if (!readOnly) autoLink(editor, { typing: true });
  }, [editor, readOnly, value, selection]);
  return null;
}

/** Focuses the editor each time `request` changes to a new number above 0. */
function FocusOnRequest({ request }: { request: number }) {
  const editor = useEditor();
  // A new editor is read-only for a moment, and can't take focus until that's over.
  const readOnly = useEditorSelector(editor, (snapshot) => snapshot.context.readOnly);
  useEffect(() => {
    if (request && !readOnly) editor.send({ type: 'focus' });
  }, [editor, request, readOnly]);
  return null;
}

function Workspace({ placeholder, compact }: { placeholder: string; compact: boolean }) {
  const editor = useEditor();
  const [target, setTarget] = useState<Target | null>(null);

  const close = () => setTarget(null);
  const finish = () => closeThen(close, () => editor.send({ type: 'focus' }));

  const saveQuote = (type: string, path: Path | undefined, props: QuoteRef | CustomQuoteRef) => {
    if (path) {
      editor.send({ type: 'block.set', at: path as never, props });
    } else {
      editor.send({ type: 'insert.block', block: { _type: type, ...props }, placement: 'auto', select: 'end' });
      // Leave a line to keep writing on when the quote lands at the end of the post.
      if (!selectors.getNextBlock(editor.getSnapshot())) editor.send({ type: 'insert.break' });
    }
    finish();
  };

  return (
    <OpenPicker.Provider value={setTarget}>
      <div className="rounded-xl border border-input bg-card text-card-foreground shadow-sm">
        <div className="flex flex-wrap gap-0.5 border-b border-border p-1.5 sm:gap-1 sm:p-2">
          <ToggleButton kind="style" name="h2" label="Heading">
            <Heading className="size-5" strokeWidth={2.5} />
          </ToggleButton>
          <ToggleButton kind="decorator" name="strong" label="Bold">
            <Bold className="size-5" strokeWidth={2.5} />
          </ToggleButton>
          <ToggleButton kind="decorator" name="em" label="Italic">
            <Italic className="size-5" />
          </ToggleButton>
          <ToggleButton kind="decorator" name="underline" label="Underline">
            <Underline className="size-5" />
          </ToggleButton>
          <IndentButton delta={-1} label="Decrease indent">
            <IndentDecrease className="size-5" />
          </IndentButton>
          <IndentButton delta={1} label="Increase indent">
            <IndentIncrease className="size-5" />
          </IndentButton>
          <LinkButton />
          <button
            type="button"
            className={buttonClass}
            aria-label="Your own quote"
            title="Your own quote"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setTarget({ kind: 'custom' })}
          >
            <Quote className="size-5" />
          </button>
          <button
            type="button"
            className="ml-auto rounded-md bg-primary px-2 sm:px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            onClick={() => setTarget({ kind: 'book' })}
          >
            + Quote
          </button>
        </div>
        <NodePlugin nodes={nodes} />
        <BehaviorPlugin behaviors={behaviors} />
        <Editable placeholder={placeholder} compact={compact} />
      </div>
      {target?.kind === 'book' && (
        <QuotePicker
          books={books}
          initial={target.initial}
          onSave={(ref) => saveQuote(QUOTE_TYPE, target.path, ref)}
          onClose={close}
        />
      )}
      {target?.kind === 'custom' && (
        <CustomQuoteDialog
          initial={target.initial}
          onSave={(quote) => saveQuote(CUSTOM_QUOTE_TYPE, target.path, quote)}
          onClose={close}
        />
      )}
      {target?.kind === 'link' && (
        <LinkDialog
          href={target.href}
          needsText={target.href === undefined && !selectors.isSelectionExpanded(editor.getSnapshot())}
          onSave={(href, text) => {
            saveLink(editor, target.at, href, text);
            finish();
          }}
          onRemove={
            target.href === undefined
              ? undefined
              : () => {
                  if (target.at)
                    editor.send({ type: 'annotation.remove', annotation: { name: LINK_TYPE }, at: target.at });
                  finish();
                }
          }
          onClose={close}
        />
      )}
    </OpenPicker.Provider>
  );
}

type Draft = { title: string; body?: PortableTextBlock[] };

function loadDraft(key: string): Draft {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null');
    // Older versions saved just the blocks when asking someone to sign in.
    if (Array.isArray(draft)) return { title: '', body: draft };
    if (draft) return draft;
  } catch {
    toast.error('A saved draft couldn’t be read, so the editor started empty.');
  }
  return { title: '' };
}

/** Forgets a saved draft. */
function removeDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.warn(`Could not remove the draft "${key}" from browser storage:`, error);
  }
}

/** A body as text, to tell whether it was changed. The order of an object's fields doesn't count. */
const fingerprint = (body: PortableTextBlock[]) =>
  JSON.stringify(toSubmission(body).body, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );

/** `sendPost` resolves to true once the post is saved. Until then the text stays put. */
export function PostEditor({
  sendPost,
  original,
  onDiscard,
  draftKey = POST_DRAFT_KEY,
  submitLabel = 'Post',
  placeholder = 'Write your post…',
  compact = false,
  focusRequest = 0,
}: {
  sendPost: (post: PortableTextBlock[]) => Promise<boolean>;
  /** The post being edited, which the editor starts from unless there's a draft of changes to it. */
  original?: PortableTextBlock[];
  /** Offers a button that throws the draft away, then calls this. */
  onDiscard?: () => void;
  draftKey?: string;
  submitLabel?: string;
  placeholder?: string;
  compact?: boolean;
  /** Raise this number to focus the editor. */
  focusRequest?: number;
}) {
  const [initial, setInitial] = useState(() => {
    const draft = loadDraft(draftKey);
    return draft.body || !original ? draft : { title: '', body: toSubmission(original).body };
  });
  const [unchanged] = useState(() => original && fingerprint(original));
  const [body, setBody] = useState(initial.body);
  const [editorKey, setEditorKey] = useState(0);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    // Nothing written, or nothing changed, means no draft.
    if (trimPortableTextBlocks(body ?? []).length === 0) return removeDraft(draftKey);
    if (unchanged && fingerprint(body!) === unchanged) return removeDraft(draftKey);
    try {
      localStorage.setItem(draftKey, JSON.stringify({ body }));
    } catch {
      toast.error('Your draft isn’t being saved: this browser is blocking or out of storage. Post before leaving.');
    }
  }, [body, draftKey, unchanged]);

  const post = toSubmission(body ?? []);
  const quoteCount = post.body.filter((block) => block._type === QUOTE_TYPE).length;

  const submit = () => {
    if (!body || sending) return;
    setSending(true);
    sendPost(post.body)
      .then((sent) => {
        if (!sent) return;
        removeDraft(draftKey); // here as well: the editor may have been closed while sending
        setInitial({ title: '' });
        setBody(undefined);
        setEditorKey((key) => key + 1); // a fresh, empty editor
      })
      .finally(() => setSending(false));
  };

  return (
    <div className={compact ? 'w-full' : 'mx-auto w-full py-10 sm:px-4'}>
      {/* Locked while sending, so nothing typed in the meantime gets cleared. */}
      <div inert={sending}>
        <EditorProvider key={editorKey} initialConfig={{ schemaDefinition, initialValue: initial.body }}>
          <ValueListener onChange={setBody} />
          <AutoLink />
          <FocusOnRequest request={focusRequest} />
          <Workspace placeholder={placeholder} compact={compact} />
        </EditorProvider>
      </div>

      {quoteCount > LIMITS.quotes && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          A post can have at most {LIMITS.quotes} quotes.
        </p>
      )}
      <div className="mt-4 flex flex-row-reverse items-center gap-3">
        <button
          type="button"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          disabled={sending}
          onClick={submit}
        >
          {sending ? 'Sending…' : submitLabel}
        </button>
        {onDiscard && (
          <button
            type="button"
            className="cursor-pointer px-2 text-sm underline disabled:opacity-50"
            disabled={sending}
            onClick={() => {
              removeDraft(draftKey);
              onDiscard();
            }}
          >
            Discard changes
          </button>
        )}
      </div>
    </div>
  );
}
