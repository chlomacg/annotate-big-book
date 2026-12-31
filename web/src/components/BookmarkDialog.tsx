import { useId, useState } from 'react';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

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
  const id = useId();

  return (
    <Modal title="Your bookmark" onClose={onClose}>
      <label htmlFor={id} className="text-sm font-medium">
        Note (optional, only you can see it)
      </label>
      <textarea
        id={id}
        autoFocus
        value={note}
        maxLength={500}
        rows={4}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-md border border-input bg-transparent p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring"
      />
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
