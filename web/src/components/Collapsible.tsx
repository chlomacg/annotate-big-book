import { useId, useLayoutEffect, useRef, useState } from 'react';

const LIMIT = 320; // px shown while collapsed
const SLACK = 80; // don't collapse something that would hide only a line or two

/** Cuts long content short behind a "Show more" button. */
export function Collapsible({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [long, setLong] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const id = useId();

  useLayoutEffect(() => {
    const element = content.current!;
    const measure = () => setLong(element.offsetHeight > LIMIT + SLACK);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const clipped = long && !expanded;
  const fade = 'linear-gradient(to bottom, black 70%, transparent)';

  return (
    <>
      <div
        ref={box}
        id={id}
        className={clipped ? 'overflow-clip' : ''}
        style={clipped ? { maxHeight: LIMIT, maskImage: fade } : undefined}
        // Tabbing to something in the hidden part opens the post, so focus is never out of sight.
        onFocus={(e) => {
          const target = e.target as HTMLElement;
          if (!clipped || target.closest('[role="dialog"]') !== box.current!.closest('[role="dialog"]')) return;
          if (target.getBoundingClientRect().bottom > box.current!.getBoundingClientRect().bottom) setExpanded(true);
        }}
      >
        <div ref={content} className="flow-root">
          {children}
        </div>
      </div>
      {long && (
        <button
          ref={button}
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          className="mt-2 cursor-pointer font-sans text-sm font-semibold text-primary underline"
          onClick={() => {
            setExpanded(!expanded);
            // After closing, bring the button back if the page has moved past it.
            if (expanded) requestAnimationFrame(() => button.current?.scrollIntoView({ block: 'nearest' }));
          }}
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </>
  );
}
