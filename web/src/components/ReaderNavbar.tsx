import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Hash, MessagesSquare, Search } from 'lucide-react';
import type { Finder } from './ReaderFind';
import bookJson from '@/bigBook.json';
import { FEED_PATH } from '../../../api/src/shared/routing';

const CHAPTERS = bookJson.sections.map(({ chapterId, title }) => ({ id: chapterId, title }));

/** The chapter under the bottom edge of the bar, and how far through it the reader is (0–100). */
function useCurrentChapter(barRef: React.RefObject<HTMLElement | null>) {
  const [current, setCurrent] = useState<{ title: string | null; progress: number }>({ title: null, progress: 0 });

  useEffect(() => {
    let frame: number | null = null;

    const measure = () => {
      frame = null;
      const barBottom = barRef.current?.getBoundingClientRect().bottom ?? 0;
      let title: string | null = null;
      let progress = 0;

      for (const chapter of CHAPTERS) {
        const rect = document.getElementById(chapter.id)?.getBoundingClientRect();
        if (!rect) continue;
        if (rect.top > barBottom + 1) break; // this one hasn't reached the bar yet
        title = chapter.title;
        const scrollable = rect.height - (window.innerHeight - barBottom);
        progress = scrollable > 0 ? Math.min(100, Math.max(0, (100 * (barBottom - rect.top)) / scrollable)) : 100;
      }

      setCurrent((old) => (old.title === title && old.progress === progress ? old : { title, progress }));
    };
    const schedule = () => {
      frame ??= requestAnimationFrame(measure);
    };

    // Also catches font and text size changes, which move every chapter.
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();

    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [barRef]);

  return current;
}

const iconClass = 'flex size-11 cursor-pointer items-center justify-center';
const floatingClass =
  'cursor-pointer w-fit px-2 mt-4 h-10 rounded-lg bg-background border border-input hover:bg-muted font-serif';

/** On phones, a top bar naming the current chapter; on wider screens only the floating Menu button. */
export function ReaderNavbar({
  menuOpen,
  toggleMenu,
  onFind,
}: {
  menuOpen: boolean;
  toggleMenu: () => void;
  onFind: (finder: Finder) => void;
}) {
  const barRef = useRef<HTMLElement>(null);
  const { title, progress } = useCurrentChapter(barRef);

  return (
    <header
      ref={barRef}
      id="navbar"
      className={`fixed top-0 left-0 right-0 z-20 md:z-50 border-b border-border bg-background pt-[env(safe-area-inset-top)] md:border-0 md:bg-transparent ${menuOpen ? 'md:hidden' : ''}`}
    >
      <nav className="h-14 px-2 grid grid-cols-[5.5rem_minmax(0,1fr)_5.5rem] items-center md:hidden">
        <div className="flex">
          <button onClick={() => onFind('search')} aria-label="Search" className={iconClass}>
            <Search className="size-5" />
          </button>
          <button onClick={() => onFind('page')} aria-label="Jump to page" className={iconClass}>
            <Hash className="size-5" />
          </button>
        </div>
        <button
          onClick={toggleMenu}
          aria-expanded={menuOpen}
          className="flex min-w-0 h-11 cursor-pointer items-center justify-center gap-1 font-serif font-black"
        >
          <span className="truncate">{title ?? 'Annotations Anonymous'}</span>
          <ChevronDown className="size-4 shrink-0" aria-hidden />
          <span className="sr-only">Table of contents</span>
        </button>
        <Link to={FEED_PATH} aria-label="Feed" className={`${iconClass} justify-self-end`}>
          <MessagesSquare className="size-5" />
        </Link>
      </nav>

      {title && (
        <div
          aria-hidden
          className="absolute bottom-0 left-0 h-0.5 bg-muted-foreground md:hidden"
          style={{ width: `${progress}%` }}
        />
      )}

      <div className="hidden max-w-7xl mx-auto px-4 md:flex justify-end gap-2">
        <button onClick={() => onFind('search')} className={`${floatingClass} flex items-center gap-1.5`}>
          <Search className="size-4" /> Search
        </button>
        <button onClick={() => onFind('page')} className={`${floatingClass} flex items-center gap-1.5`}>
          <Hash className="size-4" /> Jump to page
        </button>
        <button id="menu" onClick={toggleMenu} className={floatingClass}>
          Menu
        </button>
      </div>
    </header>
  );
}
