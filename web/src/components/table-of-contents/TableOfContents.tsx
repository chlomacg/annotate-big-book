import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dices, MessagesSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FEED_PATH } from '../../../../api/src/shared/routing';
import { shallowEqual, titlesAndLinks, type Setter } from '@/lib/utils';
import { storeSettings } from '@/lib/readerSettings';
import { ReaderSettingsMenu, type Settings } from './ReaderSettingsMenu';
import { SidebarHeader } from './SidebarHeader';
import { TocList } from './TocList';
import { useChapterRoulette } from '@/lib/hooks/useChapterRoulette';

/** Chapter titles are one size smaller than the reading text. */
const TITLE_SIZE = {
  'text-sm': 'text-xs',
  'text-base': 'text-sm',
  'text-lg': 'text-base',
  'text-xl': 'text-lg',
  'text-2xl': 'text-xl',
} as const;

const APPLY_AFTER_MS = 2000;

const ALL_LINKS = titlesAndLinks.flatMap((el) => (Array.isArray(el) ? el.slice(1).map(({ link }) => link) : el.link));

export function TableOfContents({
  open,
  closeMenu,
  jumpTo,
  settings,
  saveSettings,
  onLogIn,
}: {
  open: boolean;
  closeMenu: () => void;
  /** Closes the menu and goes to a chapter. */
  jumpTo: (chapter: string) => void;
  settings: Settings;
  saveSettings: Setter<Settings>;
  onLogIn: () => void;
}) {
  const [settingsPaneOpen, setSettingsPaneOpen] = useState(false);
  const [unsavedSettings, setUnsavedSettings] = useState(settings);
  const navRef = useRef<HTMLElement>(null);

  // Save once the settings have been left alone for a moment.
  useEffect(() => {
    if (shallowEqual(settings, unsavedSettings)) return;
    const timer = setTimeout(() => saveSettings(unsavedSettings), APPLY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [settings, unsavedSettings, saveSettings]);

  // Leaving the page before then still keeps the change.
  const latest = useRef(unsavedSettings);
  useEffect(() => {
    latest.current = unsavedSettings;
  }, [unsavedSettings]);
  useEffect(() => {
    const flush = () => storeSettings(latest.current);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  // A typeface can't be tweened, so fade the list in with the new one.
  const shownFont = useRef(unsavedSettings.font);
  useEffect(() => {
    if (shownFont.current === unsavedSettings.font) return;
    shownFont.current = unsavedSettings.font;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    navRef.current?.animate([{ opacity: 0.1 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' });
  }, [unsavedSettings.font]);

  const openAllSubMenus = useCallback(() => {
    navRef.current?.querySelectorAll('details').forEach((el) => {
      el.open = true;
    });
  }, []);

  const { activeItem, selectedItem, spin, registerItemRef } = useChapterRoulette({
    links: ALL_LINKS,
    onBeforeSpin: openAllSubMenus,
  });

  return (
    // Kept mounted, so a change of settings or a spin carries on while it's closed.
    <Dialog
      open={open}
      onClose={closeMenu}
      unmount={false}
      transition
      aria-label="Table of contents"
      className="relative z-60"
    >
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-black/50 transition-opacity duration-300 data-closed:opacity-0"
      />
      <DialogPanel
        transition
        className={`${unsavedSettings.font} bg-background border-l border-border overflow-y-auto fixed inset-y-0 right-0 w-76 subpixel-antialiased transition-transform duration-300 ease-in-out data-closed:translate-x-full`}
      >
        <SidebarHeader
          onToggleSettings={() => setSettingsPaneOpen((prev) => !prev)}
          onClose={closeMenu}
          onLogIn={onLogIn}
        />

        <ReaderSettingsMenu
          menuOpen={settingsPaneOpen}
          settings={settings}
          unsavedSettings={unsavedSettings}
          setUnsavedSettings={setUnsavedSettings}
        />

        <nav
          className={`bg-background space-y-4 px-4 pb-6 z-20 transition-[font-size,line-height] duration-300 motion-reduce:transition-none ${TITLE_SIZE[unsavedSettings.fontSize]}`}
          ref={navRef}
          onClick={(e) => {
            const chapter = (e.target as Element).closest('a')?.getAttribute('href')?.split('/#')[1];
            if (!chapter || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            jumpTo(chapter);
          }}
        >
          <Link
            to={FEED_PATH}
            className="flex w-fit items-center gap-2 rounded-lg px-4 py-2.5 font-medium bg-muted hover:bg-secondary text-secondary-foreground hover:text-foreground"
          >
            <span>Go to the feed</span>
            <MessagesSquare />
          </Link>

          <button
            onClick={spin}
            className="cursor-pointer flex items-center gap-2 rounded-lg px-4 py-2.5 font-medium bg-muted hover:bg-secondary text-secondary-foreground hover:text-foreground"
          >
            <span>I'm feeling lucky</span>
            <Dices />
          </button>

          <div className="block">
            <span>Table of Contents</span>
            <TocList
              items={titlesAndLinks}
              activeItem={activeItem}
              selectedItem={selectedItem}
              registerItemRef={registerItemRef}
            />
          </div>
        </nav>
      </DialogPanel>
    </Dialog>
  );
}
