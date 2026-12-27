import { useEffect, useRef, useState } from 'react';
import { TableOfContents } from './table-of-contents/TableOfContents';
import { BigBookContent } from './BigBookContent';
import { type Settings } from './table-of-contents/ReaderSettingsMenu';
import { LoginDialog } from './LoginDialog';
import { PromptLoginContext } from '@/lib/hooks/usePromptLogin';
import { BookProgressProvider } from '@/lib/hooks/BookProgressProvider';

export function BigBookReader() {
  const contentRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const [settings, saveSettings] = useState<Settings>(() => {
    const saved = localStorage.getItem('settings');

    return saved
      ? JSON.parse(saved)
      : {
          font: 'font-serif',
          fontSize: 'text-lg',
          justifyText: true,
        };
  });
  useEffect(() => {
    localStorage.setItem('settings', JSON.stringify(settings));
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

  return (
    <BookProgressProvider contentRef={contentRef}>
      <PromptLoginContext value={promptLogin}>
        <div className={`flex flex-col subpixel-antialiased ${settings.font}`}>
          <LoginDialog loginPrompted={loginPrompted} prompt={prompt} setLoginPrompted={setLoginPrompted} />
          <header id="navbar" className={`${menuOpen ? 'hidden' : ''} fixed top-0 left-0 right-0 z-50`}>
            <div className="max-w-7xl mx-auto px-4 flex flex-row-reverse justify-between bg-none">
              <button
                id="menu"
                onClick={() => setMenuOpen(!menuOpen)}
                className="cursor-pointer w-fit px-2 mt-4 h-10 rounded-lg bg-(--color-background) dark:text-taupe-400 dark:border-taupe-400 font-serif border"
              >
                Menu
              </button>
            </div>
          </header>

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
