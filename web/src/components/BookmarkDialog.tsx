import { useState } from 'react';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Textarea } from './ui/Input';
import { Modal } from './ui/Dialog';

export function BookmarkDialog({
  note: saved,
  saving,
  onSave,
  onRemove,
  onClose,
}: {
  note: string;
  saving: boolean;
  onSave: (note: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState(saved);

  return (
    <Modal title="Your bookmark" onClose={onClose}>
      <Field label="Note (optional, only you can see it)">
        <Textarea autoFocus value={note} maxLength={500} rows={4} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <button type="button" className="cursor-pointer text-sm underline" disabled={saving} onClick={onRemove}>
          Remove bookmark
        </button>
        <Button disabled={saving} onClick={() => onSave(note)}>
          Save note
        </Button>
      </div>
    </Modal>
  );
}
