import { toast } from '@/components/ui/toast';
import type { Settings } from '@/components/table-of-contents/ReaderSettingsMenu';

const DEFAULT_SETTINGS: Settings = { font: 'font-serif', fontSize: 'text-lg', justifyText: true };

export function loadSettings(): Settings {
  try {
    const saved = localStorage.getItem('settings');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  } catch {
    toast.error('Your saved reader settings couldn’t be read, so the defaults are in use.');
    return DEFAULT_SETTINGS;
  }
}

export function storeSettings(settings: Settings) {
  try {
    localStorage.setItem('settings', JSON.stringify(settings));
  } catch {
    toast.error('Your reader settings couldn’t be saved: this browser is blocking or out of storage.');
  }
}
