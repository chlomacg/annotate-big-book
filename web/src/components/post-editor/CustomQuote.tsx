import type { CustomQuoteRef } from '@/lib/post-editor/post';

/** A quote someone typed in. The grey border sets it apart from quotes checked against the book. */
export function CustomQuote({ value, actions }: { value: CustomQuoteRef; actions?: React.ReactNode }) {
  return (
    <figure className="my-3 rounded-r-lg border-l-4 border-input bg-muted px-4 py-3">
      <blockquote className="font-serif text-lg wrap-anywhere whitespace-pre-wrap">“{value.text}”</blockquote>
      {(value.source || actions) && (
        <figcaption className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="min-w-0 flex-1 wrap-anywhere">{value.source && `— ${value.source}`}</span>
          {actions}
        </figcaption>
      )}
    </figure>
  );
}
