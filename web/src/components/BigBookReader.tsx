import { useEffect, useRef, useState } from 'react';
import { TableOfContents } from './table-of-contents/TableOfContents';
import { BigBookContent } from './BigBookContent';
import { type Settings } from './table-of-contents/ReaderSettingsMenu';
import { LoginDialog } from './LoginDialog';
import { PromptLoginContext } from '@/lib/hooks/usePromptLogin';
import { BookProgressProvider } from '@/lib/hooks/BookProgressProvider';
import { toast } from './ui/toast';
import { ReaderNavbar } from './ReaderNavbar';

const DEFAULT_SETTINGS: Settings = { font: 'font-serif', fontSize: 'text-lg', justifyText: true };

function loadSettings(): Settings {
  try {
    const saved = localStorage.getItem('settings');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  } catch {
    toast.error('Your saved reader settings couldn’t be read, so the defaults are in use.');
    return DEFAULT_SETTINGS;
  }
}

export function BigBookReader() {
  const contentRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const [settings, saveSettings] = useState<Settings>(loadSettings);
  useEffect(() => {
    try {
      localStorage.setItem('settings', JSON.stringify(settings));
    } catch {
      toast.error('Your reader settings couldn’t be saved: this browser is blocking or out of storage.');
    }
  }, [settings]);

  const [loginPrompted, setLoginPrompted] = useState(false);
  const [prompt, setPrompt] = useState({ message: '', description: '' });

  const promptLogin =
    ({ message, description }: { message: string; description: string }) =>
    () => {
      setPrompt({ message, description });
      setLoginPrompted(true);
    };

  const closeMenu = () => setMenuOpen(false);

  // The book renders after the browser has already looked for `#chapter`, so jump there ourselves.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <BookProgressProvider contentRef={contentRef}>
      <PromptLoginContext value={promptLogin}>
        <div className={`flex flex-col subpixel-antialiased pt-(--reader-nav-height) md:pt-0 ${settings.font}`}>
          <LoginDialog loginPrompted={loginPrompted} prompt={prompt} setLoginPrompted={setLoginPrompted} />
          <ReaderNavbar menuOpen={menuOpen} toggleMenu={() => setMenuOpen(!menuOpen)} />

          <div
            id="backdrop"
            className={`${menuOpen ? '' : 'hidden'} fixed inset-0 z-30 bg-stone-900/50 transition-opacity`}
          >
            <button className="w-full h-full" onClick={closeMenu}></button>
          </div>

          <TableOfContents settings={settings} saveSettings={saveSettings} open={menuOpen} closeMenu={closeMenu} />
          <div
            ref={contentRef}
            className={`${settings.font} ${settings.justifyText ? 'text-justify' : 'text-left'} ${settings.fontSize}`}
          >
            <BigBookContent />
          </div>
        </div>
      </PromptLoginContext>
    </BookProgressProvider>
  );
}
