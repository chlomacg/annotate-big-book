import { useEffect, useRef } from 'react';

const READING_LINE_RATIO = 0.35; // 35% down from top of viewport
const BOTTOM_THRESHOLD_PX = 48;

export function useActiveParagraph(
  containerRef: React.RefObject<HTMLElement | null>,
  onActiveChange: (globalIndex: number) => void,
) {
  const onActiveChangeRef = useRef(onActiveChange);
  useEffect(() => {
    onActiveChangeRef.current = onActiveChange;
  }, [onActiveChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const visibleElements = new Set<HTMLElement>();
    let lastReportedIndex: number | null = null;
    let rafId: number | null = null;

    const evaluate = () => {
      rafId = null;
      if (visibleElements.size === 0) return;

      const atBottom =
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - BOTTOM_THRESHOLD_PX;

      let chosen: HTMLElement | null = null;

      if (atBottom) {
        // When scrolled to the very bottom, credit the deepest visible paragraph
        let maxIdx = -1;
        for (const el of visibleElements) {
          const idx = Number(el.dataset.globalIndex);
          if (idx > maxIdx) {
            maxIdx = idx;
            chosen = el;
          }
        }
      } else {
        // Pick the paragraph crossing the reading line, or closest above it
        const readingLineY = window.innerHeight * READING_LINE_RATIO;
        let bestDistance = Infinity;

        for (const el of visibleElements) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= readingLineY && rect.bottom >= readingLineY) {
            chosen = el;
            break;
          }
          const distance = Math.abs(rect.top - readingLineY);
          if (distance < bestDistance) {
            bestDistance = distance;
            chosen = el;
          }
        }
      }

      if (!chosen) return;
      const globalIndex = Number(chosen.dataset.globalIndex);
      if (!Number.isNaN(globalIndex) && globalIndex !== lastReportedIndex) {
        lastReportedIndex = globalIndex;
        onActiveChangeRef.current(globalIndex);
      }
    };

    const scheduleEvaluate = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(evaluate);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) visibleElements.add(el);
          else visibleElements.delete(el);
        }
        scheduleEvaluate();
      },
      { rootMargin: '0px', threshold: 0 },
    );

    const paragraphs = container.querySelectorAll<HTMLElement>('[data-global-index]');
    paragraphs.forEach((p) => observer.observe(p));

    window.addEventListener('scroll', scheduleEvaluate, { passive: true });
    window.addEventListener('resize', scheduleEvaluate, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', scheduleEvaluate);
      window.removeEventListener('resize', scheduleEvaluate);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [containerRef]);
}
