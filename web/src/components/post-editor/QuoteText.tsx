import { Fragment } from 'react';
import type { Quote } from '@/lib/post-editor/quote';

export function QuoteText({ quote }: { quote: Quote }) {
  return (
    <>
      {quote.runs.map((run, i) => (
        <Fragment key={i}>{run.italic ? <em>{run.text}</em> : run.text}</Fragment>
      ))}
    </>
  );
}
