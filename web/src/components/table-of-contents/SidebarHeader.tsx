import { useState } from 'react';
import { Settings as SettingsIcon } from 'lucide-react';
import { AccountMenu } from '../AccountMenu';

export function SidebarHeader({
  onToggleSettings,
  onClose,
  onLogIn,
}: {
  onToggleSettings: () => void;
  onClose: () => void;
  onLogIn: () => void;
}) {
  const [gearSpinning, setGearSpinning] = useState(false);

  return (
    <div className="flex items-center justify-between border-b border-border px-6 py-3 font-sans">
      <button
        onClick={() => {
          onToggleSettings();
          setGearSpinning(true);
        }}
        onAnimationEnd={() => setGearSpinning(false)}
        aria-label="Toggle reader settings"
        className={`cursor-pointer rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground ${gearSpinning ? 'animate-[spin_0.5s_ease-in-out_1]' : ''}`}
      >
        <SettingsIcon />
      </button>

      {/* Tapping outside or pressing Escape closes; this is for keyboards and screen readers. */}
      <button onClick={onClose} className="sr-only text-sm underline focus:not-sr-only">
        Close table of contents
      </button>

      <AccountMenu page="reader" onLogIn={onLogIn} />
    </div>
  );
}
