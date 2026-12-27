import { useState } from 'react';
import { Settings as SettingsIcon, X } from 'lucide-react';

export function SidebarHeader({ onToggleSettings, onClose }: { onToggleSettings: () => void; onClose: () => void }) {
  const [gearSpinning, setGearSpinning] = useState(false);

  return (
    <div className="flex items-center justify-between border-b border-taupe-800 px-6 py-4">
      <button
        onClick={() => {
          onToggleSettings();
          setGearSpinning(true);
        }}
        onAnimationEnd={() => setGearSpinning(false)}
        aria-label="Toggle reader settings"
        className={`cursor-pointer text-taupe-400 ${gearSpinning ? 'animate-[spin_0.5s_ease-in-out_1]' : ''}`}
      >
        <SettingsIcon />
      </button>

      <button
        onClick={onClose}
        aria-label="Close table of contents"
        className="cursor-pointer rounded-lg p-1 text-taupe-400 hover:bg-taupe-800 hover:text-white"
      >
        <X className="h-6 w-6" />
      </button>
    </div>
  );
}
