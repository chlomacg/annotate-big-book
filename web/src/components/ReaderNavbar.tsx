import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronDown, Hash, MessagesSquare, Search } from 'lucide-react';
import type { Finder } from './ReaderFind';
import bookJson from '@/bigBook.json';
import { FEED_PATH } from '../../../api/src/shared/routing';

const CHAPTERS = bookJson.sections.map(({ chapterId, title }) => ({ id: chapterId, title }));

const START = 20; // px below the bar at which an arriving heading starts to move into it
const ARROW = 20; // px the arrow and its gap take up beside the name
const MAX_HEIGHT = 44; // px of the bar a name may fill
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** A chapter name as the bar shows it: on the same lines as its heading, in text small enough to fit. */
type Name = { text: string; fontSize: number; lineHeight: number; width: number };

const canvas = document.createElement('canvas').getContext('2d')!;

function fitName(heading: HTMLElement, title: string, room: number): Name {
  const style = getComputedStyle(heading);
  const headingSize = parseFloat(style.fontSize);
  const lineHeight = parseFloat(style.lineHeight) / headingSize;

  // Break the title after the same words as the heading does.
  const lines: string[] = [];
  const words = title.split(' ');
  const node = heading.firstChild!;
  const range = document.createRange();
  let lineTop = -Infinity;
  for (const [i, match] of [...heading.textContent!.matchAll(/\S+/g)].entries()) {
    if (i >= words.length) break;
    range.setStart(node, match.index);
    range.setEnd(node, match.index + 1);
    const { top } = range.getBoundingClientRect();
    if (top > lineTop + headingSize / 2) {
      lines.push(words[i]);
      lineTop = top;
    } else {
      lines[lines.length - 1] += ` ${words[i]}`;
    }
  }

  canvas.font = style.font;
  const widest = Math.max(...lines.map((line) => canvas.measureText(line.toUpperCase()).width));
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const fontSize = Math.min(
    0.875 * rem,
    (headingSize * (room - 1)) / widest,
    MAX_HEIGHT / (lines.length * lineHeight),
  );
  return { text: lines.join('\n'), fontSize, lineHeight, width: (widest * fontSize) / headingSize };
}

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
 * the place of the old name, which fades. It keeps its line breaks, so it lands exactly as the bar
 * then shows it. It follows the finger, so stopping halfway leaves it halfway.
 */
function useCurrentChapter({ barRef, nameRef, movingRef }: Bar) {
  const [current, setCurrent] = useState<{ name: Name | null; progress: number }>({ name: null, progress: 0 });

  useEffect(() => {
    let frame: number | null = null;
    let hidden: HTMLElement | null = null; // the real heading, while its copy is moving
    const phone = window.matchMedia('(max-width: 767px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Kept between scrolls, so a name is only measured again when the layout changes.
    const names = new Map<number, Name>();
    const nameOf = (index: number, heading: HTMLElement, room: number) => {
      let fitted = names.get(index);
      if (!fitted) names.set(index, (fitted = fitName(heading, CHAPTERS[index].title, room)));
      return fitted;
    };

    const rest = () => {
      if (hidden) hidden.style.opacity = '';
      hidden = null;
      if (movingRef.current) movingRef.current.style.display = 'none';
      if (nameRef.current) {
        nameRef.current.style.opacity = '';
        const arrow = nameRef.current.nextElementSibling as SVGElement;
        arrow.style.opacity = '';
        arrow.style.transform = '';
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
      const room = slot.width - ARROW;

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

      if (arriving && !still.matches) {
        const { heading, box, index } = arriving;
        const from = barBottom + START + box.height / 2;
        const t = clamp((from - (box.top + box.height / 2)) / (from - slotY));
        const travel = 1 - (1 - t) ** 2;
        // Shrinks ahead of its rise, to be narrow enough by the time it passes between the buttons.
        const shrink = 1 - (1 - t) ** 4;
        const mix = (a: number, b: number, amount: number) => a + (b - a) * amount;

        const next = nameOf(index, heading, room);
        const headingStyle = getComputedStyle(heading);
        const scale = mix(1, next.fontSize / parseFloat(headingStyle.fontSize), shrink);

        moving.textContent = next.text;
        Object.assign(moving.style, {
          display: 'block',
          font: headingStyle.font,
          transform: `translate(-50%, -50%) scale(${scale})`,
          left: `${mix(box.left + box.width / 2, slot.left + room / 2, shrink)}px`,
          top: `${mix(from, slotY, travel)}px`,
        });
        heading.style.opacity = '0'; // still there for screen readers
        hidden = heading;

        // The old name is gone before the heading reaches it.
        name.style.opacity = String(clamp(1 - t * 4));
        // The arrow slides to the end of the new name, out of sight while the heading goes by.
        const arrow = name.nextElementSibling as SVGElement;
        arrow.style.opacity = String(Math.max(clamp(1 - t * 4), clamp(t * 4 - 3)));
        arrow.style.transform = `translateX(${((next.width - name.offsetWidth) / 2) * travel}px)`;
      }

      const chapter = CHAPTERS[at];
      let progress = 0;
      let current: Name | null = null;
      if (chapter) {
        const element = document.getElementById(chapter.id)!;
        // The name only shows on phones; elsewhere the bar has no slot to fit it to.
        if (phone.matches) current = nameOf(at, element.querySelector('h1')!, room);
        const rect = element.getBoundingClientRect();
        const scrollable = rect.height - (window.innerHeight - barBottom);
        progress = scrollable > 0 ? clamp((barBottom - rect.top) / scrollable) * 100 : 100;
      }
      // Drawn in this same frame, so the new name is there the moment the moving heading goes.
      flushSync(() =>
        setCurrent((old) =>
          old.name === current && old.progress === progress ? old : { name: current, progress },
        ),
      );
    };
    const schedule = () => {
      frame ??= requestAnimationFrame(measure);
    };

    // Also catches font and text size changes, which move every chapter.
    const relayout = () => {
      names.clear();
      schedule();
    };
    const resize = new ResizeObserver(relayout);
    resize.observe(document.body);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', relayout);
    schedule();

    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', relayout);
      if (frame !== null) cancelAnimationFrame(frame);
      rest();
    };
  }, [barRef, nameRef, movingRef]);

  return current;
}

const iconClass = 'flex size-11 cursor-pointer items-center justify-center';
// Centred in the chapter title's bar, which is 50px tall above its border.
const floatingClass =
  'cursor-pointer w-fit px-2 mt-[5px] h-10 rounded-lg bg-background border border-input hover:bg-muted font-serif';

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
  const { name, progress } = useCurrentChapter({ barRef, nameRef, movingRef });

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
            className="flex min-w-0 h-11 cursor-pointer items-center justify-center gap-1"
          >
            {/* Styled like the headings, so one can turn into the other without a jump. */}
            <span
              ref={nameRef}
              className={`shrink-0 text-center ${
                name
                  ? 'whitespace-pre font-bold uppercase'
                  : // One word per line where the bar is too narrow for both.
                    'w-min font-serif leading-tight font-black sm:w-auto sm:whitespace-nowrap'
              }`}
              style={name ? { fontSize: name.fontSize, lineHeight: name.lineHeight } : undefined}
            >
              {name?.text ?? 'Annotations Anonymous'}
            </span>
            <ChevronDown className="size-4 shrink-0" aria-hidden />
            <span className="sr-only">Table of contents</span>
          </button>
          <Link to={FEED_PATH} aria-label="Feed" className={`${iconClass} justify-self-end`}>
            <MessagesSquare className="size-5" />
          </Link>
        </nav>

        {name && (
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
      <div ref={movingRef} aria-hidden className="pointer-events-none fixed z-20 hidden whitespace-pre text-center uppercase md:!hidden" />
    </>
  );
}
