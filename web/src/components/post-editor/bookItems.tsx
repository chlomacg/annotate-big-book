/**
 * Stand-ins for the `book-reader/` components used by BigBookContent.tsx.
 * Change the styling here to match the reader.
 */
import type { ReactNode } from 'react';
import { type List as ListJson } from '../../../books/scripts/lib/parsedText';

export const Title = ({ children }: { children: ReactNode }) => (
  <h2 className="mt-2 mb-6 text-center font-serif text-3xl font-black text-balance">{children}</h2>
);

/** `className` is pre-computed in the book JSON. */
export const Paragraph = ({ className, children }: { className: string; children: ReactNode }) => (
  <p className={`mb-4 ${className}`}>{children}</p>
);

// Written out in full so Tailwind can find the class names.
const LIST_STYLES: Record<ListJson['listStyle'], string> = {
  decimal: 'list-decimal',
  'alpha-parentheses': 'list-alpha-parentheses list-[lower-alpha]',
  '[upper-roman]': 'list-[upper-roman]',
  '[lower-roman]': 'list-[lower-roman]',
};

export const List = ({ style, children }: { style: ListJson['listStyle']; children: ReactNode }) => (
  <ol className={`mb-4 pl-10 ${LIST_STYLES[style]}`}>{children}</ol>
);

export const ListItem = ({ children }: { children: ReactNode }) => <li className="mb-2 pl-1">{children}</li>;

export const CenteredParagraph = ({ indent, children }: { indent: number; children: ReactNode }) => (
  <p className="text-center" style={indent ? { paddingLeft: `${indent}em` } : undefined}>
    {children}
  </p>
);

export const Footnote = ({ symbol, children }: { symbol: string; children: ReactNode }) => (
  <aside className="mb-4 border-t border-border pt-2 text-base leading-7 text-muted-foreground">
    <span className="mr-1">{symbol}</span>
    {children}
  </aside>
);

export const Unquotable = ({ label }: { label: string }) => (
  <p className="mb-4 rounded-md border border-dashed border-border bg-muted px-4 py-3 text-center font-sans text-sm">
    {label} (can’t be quoted)
  </p>
);
