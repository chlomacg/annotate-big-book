import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Hash, MessagesSquare, Search } from 'lucide-react';
import type { Finder } from './ReaderFind';
import bookJson from '@/bigBook.json';
import { FEED_PATH } from '../../../api/src/shared/routing';

const CHAPTERS = bookJson.sections.map(({ chapterId, title }) => ({ id: chapterId, title }));

const START = 12; // px below the bar at which an arriving heading starts to move into it
const clamp = (value: number) => Math.min(1, Math.max(0, value));

type Bar = {
  barRef: React.RefObject<HTMLElement | null>;
  /** Where the chapter name sits in the bar. */
  nameRef: React.RefObject<HTMLSpanElement | null>;
  /** The copy of the next heading that travels up into the bar. */
  movingRef: React.RefObject<HTMLDivElement | null>;
};

/**
 * The chapter named in the bar and how far through it the reader is (0–100).
 *
 * On phones the next chapter's heading merges into the bar as you scroll: it rises and shrinks into
 * the place of the old name, which fades. It follows the finger, so stopping halfway leaves it halfway.
 */
function useCurrentChapter({ barRef, nameRef, movingRef }: Bar) {
  const [current, setCurrent] = useState<{ title: string | null; progress: number }>({ title: null, progress: 0 });

  useEffect(() => {
    let frame: number | null = null;
    let hidden: HTMLElement | null = null; // the real heading, while its copy is moving
    const phone = window.matchMedia('(max-width: 767px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');

    const rest = () => {
      if (hidden) hidden.style.opacity = '';
      hidden = null;
      if (movingRef.current) movingRef.current.style.display = 'none';
      if (nameRef.current) {
        nameRef.current.style.opacity = '';
        (nameRef.current.nextElementSibling as SVGElement).style.opacity = '';
      }
    };

    const measure = () => {
      frame = null;
      const bar = barRef.current;
      const name = nameRef.current;
      const moving = movingRef.current;
      if (!bar || !name || !moving) return;
      rest();

      const barBottom = bar.getBoundingClientRect().bottom;
      const slot = name.parentElement!.getBoundingClientRect();
      const slotY = slot.top + slot.height / 2;

      // A chapter takes over the bar once its heading has risen to where the name sits.
      let at = -1;
      let arriving: { heading: HTMLElement; box: DOMRect; index: number } | null = null;
      for (const [index, chapter] of CHAPTERS.entries()) {
        const element = document.getElementById(chapter.id);
        const heading = element?.querySelector('h1');
        if (!element || !heading) continue;
        if (!phone.matches) {
          if (element.getBoundingClientRect().top > barBottom + 1) break;
          at = index;
          continue;
        }
        const box = heading.getBoundingClientRect();
        if (box.top + box.height / 2 <= slotY + 0.5) {
          at = index;
          continue;
        }
        if (box.top < barBottom + START) arriving = { heading, box, index };
        break;
      }

      let shown = at;
      if (arriving && !still.matches) {
        const { heading, box, index } = arriving;
        const from = barBottom + START + box.height / 2;
        const t = clamp((from - (box.top + box.height / 2)) / (from - slotY));

        const headingStyle = getComputedStyle(heading);
        const size = parseFloat(headingStyle.fontSize);
        // Matches the chapter name's `text-sm`; the bar may still be showing the larger site name.
        const barSize = 0.875 * parseFloat(getComputedStyle(document.documentElement).fontSize);
        const room = slot.width - 20; // beside the arrow
        const mix = (a: number, b: number) => a + (b - a) * t;

        moving.textContent = heading.textContent;
        Object.assign(moving.style, {
          display: 'block',
          // Scaled rather than resized, so a two-line heading keeps its line breaks on the way.
          font: headingStyle.font,
          transform: `translate(-50%, -50%) scale(${mix(1, barSize / size)})`,
          width: `${box.width}px`,
          left: `${mix(box.left + box.width / 2, slot.left + slot.width / 2)}px`,
          top: `${mix(box.top + box.height / 2, slotY)}px`,
          opacity: '1',
        });
        heading.style.opacity = '0'; // still there for screen readers
        hidden = heading;

        // A title too long for the bar can't slide in whole, so it hands over halfway.
        const oneLine = box.height < parseFloat(headingStyle.lineHeight) * 1.5;
        const probe = document.createRange();
        probe.selectNodeContents(heading);
        const same = heading.textContent?.toLowerCase() === CHAPTERS[index].title.toLowerCase();
        const fits = oneLine && same && (probe.getBoundingClientRect().width * barSize) / size <= room;
        if (fits) {
          name.style.opacity = String(clamp(1 - t * 1.6));
        } else {
          // Old name out, heading out, new name in, so two titles are never read over each other.
          if (t >= 0.7) shown = index;
          name.style.opacity = String(t < 0.7 ? clamp(1 - t * 2.5) : clamp((t - 0.7) / 0.3));
          moving.style.opacity = String(clamp((0.75 - t) * 4));
          // The arrow would sit across a wide heading passing by.
          (name.nextElementSibling as SVGElement).style.opacity = name.style.opacity;
        }
      }

      const chapter = CHAPTERS[shown];
      let progress = 0;
      if (chapter) {
        const rect = document.getElementById(chapter.id)!.getBoundingClientRect();
        const scrollable = rect.height - (window.innerHeight - barBottom);
        progress = scrollable > 0 ? clamp((barBottom - rect.top) / scrollable) * 100 : 100;
      }
      const title = chapter?.title ?? null;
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
      rest();
    };
  }, [barRef, nameRef, movingRef]);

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
  const nameRef = useRef<HTMLSpanElement>(null);
  const movingRef = useRef<HTMLDivElement>(null);
  const { title, progress } = useCurrentChapter({ barRef, nameRef, movingRef });

  return (
    <>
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
            {/* In capitals like the headings, so one can turn into the other without a jump. */}
            <span ref={nameRef} className={`truncate ${title ? 'text-sm uppercase' : ''}`}>
              {title ?? 'Annotations Anonymous'}
            </span>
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
      {/* Outside the header, so it is placed against the screen. */}
      <div ref={movingRef} aria-hidden className="pointer-events-none fixed z-20 hidden text-center md:!hidden" />
    </>
  );
}
