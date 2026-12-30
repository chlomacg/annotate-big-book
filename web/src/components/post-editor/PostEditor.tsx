import {
  defineBlockObject,
  defineDecorator,
  defineSchema,
  defineTextBlock,
  EditorProvider,
  PortableTextEditable,
  useEditor,
  useEditorSelector,
  type BlockObjectRenderProps,
  type Editor,
  type PortableTextBlock,
} from '@portabletext/editor';
import { defineBehavior, execute } from '@portabletext/editor/behaviors';
import { BehaviorPlugin, EditorRefPlugin, NodePlugin } from '@portabletext/editor/plugins';
import * as selectors from '@portabletext/editor/selectors';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { LIMITS } from '@/lib/post-editor/limits';
import { QUOTE_TYPE, resolveQuote, toSubmission, type QuoteRef } from '@/lib/post-editor/post';
import { QuotePicker } from './QuotePicker';
import { QuoteText } from './QuoteText';

import bigBook from '@/bigBook.json';
import { buildBook, type Book, type BookSource } from '@/lib/post-editor/bookModel';
import type { BookJson } from '../../../books/scripts/lib/parsedText';
import { useMutation } from '@tanstack/react-query';
import { queryClient, trpc } from '@/lib/backend';
import { toast } from 'sonner';

/**
 * To add a book: drop its BookJson file in this folder and add an entry here.
 * `id` is saved inside posts, so don't change it afterwards.
 */
const sources: BookSource[] = [{ id: 'big-book', title: 'Alcoholics Anonymous', data: bigBook as unknown as BookJson }];

const books: Book[] = sources.map(buildBook);

const STORAGE_KEY = 'quote-post-draft';

// No "blockquote" style on purpose: quotes can only come from the picker.
const schemaDefinition = defineSchema({
  styles: [{ name: 'normal' }, { name: 'h2' }],
  decorators: [{ name: 'strong' }, { name: 'em' }],
  blockObjects: [
    {
      name: QUOTE_TYPE,
      fields: [
        { name: 'bookId', type: 'string' },
        { name: 'chapterId', type: 'string' },
        { name: 'ranges', type: 'string' },
      ],
    },
  ],
});

type Target = { path?: BlockObjectRenderProps['path']; initial?: QuoteRef };
const OpenPicker = createContext<(target: Target) => void>(() => {});

function QuoteBlock({ attributes, children, node, path, selected }: BlockObjectRenderProps) {
  const editor = useEditor();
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
            'This quote’s source is unavailable.'
          )}
        </blockquote>
        <figcaption className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="flex-1">{quote?.citation}</span>
          <button type="button" className="underline" onClick={() => openPicker({ path, initial: ref })}>
            Edit
          </button>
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
        </figcaption>
      </figure>
    </div>
  );
}

// Kept at module scope so NodePlugin doesn't re-register on every render.
const nodes = [
  defineTextBlock({
    type: 'block',
    render: ({ attributes, children, node }) =>
      node.style === 'h2' ? (
        <h2 {...attributes} className="mt-4 mb-2 text-2xl font-bold">
          {children}
        </h2>
      ) : (
        <p {...attributes} className="mb-3">
          {children}
        </p>
      ),
  }),
  defineDecorator({ type: 'strong', render: ({ children }) => <strong>{children}</strong> }),
  defineDecorator({ type: 'em', render: ({ children }) => <em>{children}</em> }),
  defineBlockObject({ type: QUOTE_TYPE, render: (props) => <QuoteBlock {...props} /> }),
];

// Backspace on an empty first line removes it. Without this, phones (which have no
// forward-delete key) can't get rid of an empty line above a quote.
const behaviors = [
  defineBehavior({
    on: 'delete.backward',
    guard: ({ snapshot }) => {
      const block = selectors.getFocusTextBlock(snapshot);
      if (!block || !selectors.isSelectionCollapsed(snapshot)) return false;
      const { value } = snapshot.context;
      const empty = block.node.children.length === 1 && block.node.children[0].text === '';
      return empty && value.length > 1 && value[0]._key === block.node._key ? { path: block.path } : false;
    },
    actions: [(_, { path }) => [execute({ type: 'delete.block', at: path })]],
  }),
];

const buttonClass =
  'rounded-md px-3 py-1.5 text-sm hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground';

function ToggleButton({ kind, name, label }: { kind: 'decorator' | 'style'; name: string; label: string }) {
  const editor = useEditor();
  const active = useEditorSelector(
    editor,
    kind === 'style' ? selectors.isActiveStyle(name) : selectors.isActiveDecorator(name),
  );
  return (
    <button
      type="button"
      className={buttonClass}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        editor.send(
          kind === 'style' ? { type: 'style.toggle', style: name } : { type: 'decorator.toggle', decorator: name },
        );
        editor.send({ type: 'focus' });
      }}
    >
      {label}
    </button>
  );
}

/** Reports the live document. (`mutation` events are batched and can lag behind a reload.) */
function ValueListener({ onChange }: { onChange: (value: PortableTextBlock[]) => void }) {
  const value = useEditorSelector(useEditor(), (snapshot) => snapshot.context.value);
  useEffect(() => onChange(value), [value, onChange]);
  return null;
}

function Workspace() {
  const editor = useEditor();
  const [target, setTarget] = useState<Target | null>(null);

  // Focus the editor only once the modal is gone; it can't take focus while the dialog is open.
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (refocus) editor.send({ type: 'focus' });
  }, [editor, refocus]);

  const save = (ref: QuoteRef) => {
    if (target?.path) {
      editor.send({ type: 'block.set', at: target.path as never, props: ref });
    } else {
      editor.send({ type: 'insert.block', block: { _type: QUOTE_TYPE, ...ref }, placement: 'auto', select: 'end' });
      // Leave a line to keep writing on when the quote lands at the end of the post.
      if (!selectors.getNextBlock(editor.getSnapshot())) editor.send({ type: 'insert.break' });
    }
    setTarget(null);
    setRefocus((n) => n + 1);
  };

  return (
    <OpenPicker.Provider value={setTarget}>
      <div className="rounded-xl border border-input bg-card text-card-foreground shadow-sm">
        <div className="flex flex-wrap gap-1 border-b border-border p-2">
          <ToggleButton kind="style" name="h2" label="Heading" />
          <ToggleButton kind="decorator" name="strong" label="Bold" />
          <ToggleButton kind="decorator" name="em" label="Italic" />
          <button
            type="button"
            className="ml-auto rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            onClick={() => setTarget({})}
          >
            + Quote
          </button>
        </div>
        <NodePlugin nodes={nodes} />
        <BehaviorPlugin behaviors={behaviors} />
        <PortableTextEditable
          aria-label="Post body"
          className="min-h-72 p-4 outline-none"
          renderPlaceholder={() => <span className="text-muted-foreground p-4">Write your post…</span>}
        />
      </div>
      {target && <QuotePicker books={books} initial={target.initial} onSave={save} onClose={() => setTarget(null)} />}
    </OpenPicker.Provider>
  );
}

type Draft = { title: string; body?: PortableTextBlock[] };

function loadDraft(): Draft {
  try {
    const draft = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (draft) return draft;
  } catch {
    // Storage blocked or corrupted: start empty.
  }
  return { title: '' };
}

export function PostEditor({ sendPost }: { sendPost: (post: PortableTextBlock[]) => void }) {
  const [initial] = useState(loadDraft);
  const [body, setBody] = useState(initial.body);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ body }));
    } catch {
      // Autosave is best-effort.
    }
  }, [body]);

  const post = toSubmission(body ?? []);
  const quoteCount = post.body.filter((block) => block._type === QUOTE_TYPE).length;

  const editorRef = useRef<Editor>(null);

  const clearEditor = () => {
    editorRef.current?.send({
      type: 'update value',
      value: undefined,
    });
  };

  return (
    <main className="mx-auto w-full px-4 py-10">
      <EditorProvider initialConfig={{ schemaDefinition, initialValue: initial.body }}>
        <EditorRefPlugin ref={editorRef} />
        <ValueListener onChange={setBody} />
        <Workspace />
      </EditorProvider>

      {quoteCount > LIMITS.quotes && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          A post can have at most {LIMITS.quotes} quotes.
        </p>
      )}
      <div className="mt-4 flex flex-row-reverse items-center gap-3">
        <button
          type="button"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          onClick={() => {
            if (body) {
              sendPost(body);
              clearEditor();
            }
          }}
        >
          Post
        </button>
      </div>
    </main>
  );
}
