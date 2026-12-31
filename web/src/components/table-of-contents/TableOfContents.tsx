import { useCallback, useRef, useState } from 'react';
import { Dices, MessagesSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FEED_PATH } from '../../../../api/src/shared/routing';
import { titlesAndLinks, type Setter } from '@/lib/utils';
import { ReaderSettingsMenu, type Settings } from './ReaderSettingsMenu';
import { SidebarHeader } from './SidebarHeader';
import { TocList } from './TocList';
import { useChapterRoulette } from '@/lib/hooks/useChapterRoulette';

const ALL_LINKS = titlesAndLinks.flatMap((el) => (Array.isArray(el) ? el.slice(1).map(({ link }) => link) : el.link));

export function TableOfContents({
  open,
  closeMenu,
  settings,
  saveSettings,
}: {
  open: boolean;
  closeMenu: () => void;
  settings: Settings;
  saveSettings: Setter<Settings>;
}) {
  const [settingsPaneOpen, setSettingsPaneOpen] = useState(false);
  const [unsavedSettings, setUnsavedSettings] = useState(settings);
  const navRef = useRef<HTMLElement>(null);

  const openAllSubMenus = useCallback(() => {
    navRef.current?.querySelectorAll('details').forEach((el) => {
      el.open = true;
    });
  }, []);

  const { activeItem, selectedItem, spin, registerItemRef } = useChapterRoulette({
    links: ALL_LINKS,
    onBeforeSpin: openAllSubMenus,
    onComplete: closeMenu,
  });

  return (
    <aside
      id="sidebar"
      className={`${open ? '' : 'translate-x-full'} ${unsavedSettings.font} ${unsavedSettings.fontSize} bg-(--color-background) z-60 overflow-y-auto fixed inset-y-0 right-0 w-76 transform transition-transform duration-300 ease-in-out`}
    >
      <SidebarHeader onToggleSettings={() => setSettingsPaneOpen((prev) => !prev)} onClose={closeMenu} />

      <ReaderSettingsMenu
        menuOpen={settingsPaneOpen}
        settings={settings}
        saveSettings={saveSettings}
        unsavedSettings={unsavedSettings}
        setUnsavedSettings={setUnsavedSettings}
      />

      <nav className="bg-(--color-background) space-y-4 px-4 z-20" ref={navRef}>
        <Link
          to={FEED_PATH}
          className="flex w-fit items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium bg-muted hover:bg-secondary text-secondary-foreground hover:text-foreground"
        >
          <span>Go to the feed</span>
          <MessagesSquare />
        </Link>

        <button
          onClick={spin}
          className="cursor-pointer flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium bg-muted hover:bg-secondary text-secondary-foreground hover:text-foreground"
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
    </aside>
  );
}
