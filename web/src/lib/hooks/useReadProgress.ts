import { useEffect, useRef } from 'react';

const wide = window.matchMedia('(min-width: 48rem)');

/**
 * Fills a bar as its chapter is read. It's drawn straight onto the element: re-rendering the chapter
 * for every step of a scroll would make scrolling stutter. On phones the reader's top bar does this.
 */
export function useReadProgress(chapterId: string) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const chapter = document.getElementById(chapterId);
    if (!chapter) return;
    let shown = 0;

    const draw = () => {
      if (!wide.matches || !barRef.current) return;
      // From the chapter's top reaching the top of the screen, to its end reaching the bottom.
      const { top, height } = chapter.getBoundingClientRect();
      const scrollable = height - window.innerHeight;
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, -top / scrollable)) : top <= 0 ? 1 : 0;
      if (progress === shown) return;
      shown = progress;
      barRef.current.style.transform = `scaleX(${progress})`;
    };

    draw();
    window.addEventListener('scroll', draw, { passive: true });
    window.addEventListener('resize', draw, { passive: true });
    return () => {
      window.removeEventListener('scroll', draw);
      window.removeEventListener('resize', draw);
    };
  }, [chapterId]);

  return barRef;
}
