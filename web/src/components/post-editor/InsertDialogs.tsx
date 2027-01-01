import { useState } from 'react';
import { LIMITS } from '@/lib/post-editor/limits';
import { parseLink } from '@/lib/post-editor/link';
import type { CustomQuoteRef } from '@/lib/post-editor/post';
import { Field } from '../ui/Field';
import { Input, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';

const primaryButton =
  'cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90';

/** Asks for a link's address, and for its text when none is selected. */
export function LinkDialog({
  href = '',
  needsText,
  onSave,
  onRemove,
  onClose,
}: {
  href?: string;
  needsText: boolean;
  onSave: (href: string, text: string) => void;
  /** Given when there is already a link to take away. */
  onRemove?: () => void;
  onClose: () => void;
}) {
  const [address, setAddress] = useState(href);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();

  return (
    <Modal title={onRemove ? 'Edit link' : 'Add link'} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const link = parseLink(address);
          if (link) onSave(link, text.trim() || address.trim());
          else setError('Enter a web address, like example.com.');
        }}
      >
        <Field label="Address" help="A web page, like example.com/article." error={error}>
          <Input
            type="url"
            data-autofocus
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setError(undefined);
            }}
            invalid={!!error}
          />
        </Field>
        {needsText && (
          <Field label="Text (optional)" help="What readers see. Leave empty to show the address.">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
        )}
        <div className="flex flex-row-reverse items-center gap-3">
          <button type="submit" className={primaryButton}>
            {onRemove ? 'Save' : 'Add link'}
          </button>
          {onRemove && (
            <button type="button" className="cursor-pointer px-2 py-2 text-sm underline" onClick={onRemove}>
              Remove link
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

/** Asks for a quote in the person's own typing, and where it's from. */
export function CustomQuoteDialog({
  initial,
  onSave,
  onClose,
}: {
  initial?: CustomQuoteRef;
  onSave: (quote: CustomQuoteRef) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(initial?.text ?? '');
  const [source, setSource] = useState(initial?.source ?? '');
  const [error, setError] = useState<string>();

  return (
    <Modal title={initial ? 'Edit quote' : 'Add your own quote'} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (text.trim()) onSave({ text: text.trim(), source: source.trim() });
          else setError('Enter the quote.');
        }}
      >
        <Field label="Quote" help="Quotation marks are added for you." error={error}>
          <Textarea
            data-autofocus
            rows={5}
            maxLength={LIMITS.customQuoteLength}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(undefined);
            }}
            invalid={!!error}
          />
        </Field>
        <Field label="Source (optional)" help="A person, book or website.">
          <Input
            maxLength={LIMITS.sourceLength}
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
        </Field>
        <button type="submit" className={`self-end ${primaryButton}`}>
          {initial ? 'Save' : 'Add quote'}
        </button>
      </form>
    </Modal>
  );
}
