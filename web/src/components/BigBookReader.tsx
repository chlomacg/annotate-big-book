import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TableOfContents } from './table-of-contents/TableOfContents';
import { BigBookContent } from './BigBookContent';
import { type Settings } from './table-of-contents/ReaderSettingsMenu';
import { LoginDialog } from './LoginDialog';
import { PromptLoginContext } from '@/lib/hooks/usePromptLogin';
import { BookProgressProvider } from '@/lib/hooks/BookProgressProvider';
import { loadSettings, storeSettings } from '@/lib/readerSettings';
import { ReaderNavbar } from './ReaderNavbar';
import { ReaderFind, type Finder } from './ReaderFind';
import { closeThen } from '@/lib/closeThen';
import { captureSpot, keepSpotOnResize } from '@/lib/readingSpot';

export function BigBookReader() {
  const contentRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const [settings, setSettings] = useState<Settings>(loadSettings);
  useEffect(() => storeSettings(settings), [settings]);

  // A new font or size moves every line, so note where the reader is and put them back.
  const restoreSpot = useRef<(() => void) | null>(null);
  const saveSettings = useCallback((next: React.SetStateAction<Settings>) => {
    if (contentRef.current) restoreSpot.current = captureSpot(contentRef.current);
    setSettings(next);
  }, []);
  useLayoutEffect(() => {
    const restore = restoreSpot.current;
    if (!restore) return;
    restoreSpot.current = null;
    restore();
    // A font used for the first time arrives a moment later and reflows again.
    document.fonts.ready.then(restore);
  }, [settings]);

  useEffect(() => keepSpotOnResize(contentRef.current!), []);

  // With `viewport-fit=cover`, Safari restyles the entire page at every step of its toolbar sliding in or
  // out. The whole book is on this page, so scrolling would stutter whenever it changes direction.
  useEffect(() => {
    const viewport = document.querySelector<HTMLMetaElement>('meta[name=viewport]')!;
    const { content } = viewport;
    viewport.content = content.replace(/,\s*viewport-fit=cover/, '');
    return () => {
      viewport.content = content;
    };
  }, []);

  const [finder, setFinder] = useState<Finder | null>(null);
  const closeFinder = useCallback(() => setFinder(null), []);

  const [loginPrompted, setLoginPrompted] = useState(false);
  const [prompt, setPrompt] = useState({ message: '', description: '' });

  const promptLogin =
    ({ message, description }: { message: string; description: string }) =>
    () => {
      setPrompt({ message, description });
      setLoginPrompted(true);
    };

  const closeMenu = () => {
    // Settings changed in the menu move the page, and on iPhones closing it would undo that.
    const keepSpot = captureSpot(contentRef.current!);
    closeThen(
      () => setMenuOpen(false),
      () => keepSpot?.(),
    );
  };
  const jumpTo = (chapter: string) =>
    closeThen(
      () => setMenuOpen(false),
      () => {
        window.location.hash = chapter;
      },
    );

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
          <ReaderNavbar menuOpen={menuOpen} toggleMenu={() => setMenuOpen(!menuOpen)} onFind={setFinder} />
          <ReaderFind open={finder} contentRef={contentRef} onClose={closeFinder} />

          <TableOfContents
            onLogIn={() => {
              closeMenu();
              promptLogin({ message: 'Hello 👋', description: 'Come on in!' })();
            }}
            settings={settings}
            saveSettings={saveSettings}
            open={menuOpen}
            closeMenu={closeMenu}
            jumpTo={jumpTo}
          />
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
