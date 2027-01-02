type Spot = { target: Element | Range; offset: number; scrolledTo: number };

/** Where the last restore left the page, so repeated changes don't creep away from the first line. */
let last: Spot | null = null;

/** Where readable text starts: below the phone's top bar, or the chapter title that sticks on wider screens. */
const barBottom = () =>
  window.matchMedia('(min-width: 48rem)').matches
    ? 64
    : (document.getElementById('navbar')?.getBoundingClientRect().bottom ?? 0);

function find(content: HTMLElement): Spot | null {
  const line = barBottom();
  // This runs at every pause in scrolling, so don't measure the whole book up to here.
  const blocks = content.querySelectorAll('[data-global-index]');
  let [first, end] = [0, blocks.length];
  while (first < end) {
    const middle = (first + end) >> 1;
    if (blocks[middle].getBoundingClientRect().bottom > line + 4) end = middle;
    else first = middle + 1;
  }
  const block = blocks[first];
  if (!block) return null;

  let target: Element | Range = block;
  if (block.getBoundingClientRect().top < line) {
    // Partway through a paragraph: find the first character still showing.
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    search: for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      let [low, high] = [0, node.length];
      while (low < high) {
        const middle = (low + high) >> 1;
        range.setStart(node, middle);
        range.setEnd(node, middle + 1);
        if (range.getBoundingClientRect().top >= line - 4) high = middle;
        else low = middle + 1;
      }
      if (low < node.length) {
        range.setStart(node, low);
        range.setEnd(node, low + 1);
        target = range;
        break search;
      }
    }
  }

  return { target, offset: target.getBoundingClientRect().top - line, scrolledTo: window.scrollY };
}

/** Remembers the line of text at the top of the screen, so it can be put back after a reflow. */
export function captureSpot(content: HTMLElement): (() => void) | null {
  if (window.scrollY === 0) return null;
  const spot = last && Math.abs(window.scrollY - last.scrolledTo) < 2 ? last : find(content);
  if (!spot) return null;

  return () => {
    const moved = spot.target.getBoundingClientRect().top - barBottom() - spot.offset;
    window.scrollBy({ top: moved, behavior: 'instant' });
    last = { ...spot, scrolledTo: window.scrollY };
  };
}

/** Keeps the reader's place when the window changes width or a phone is turned. Returns a cleanup. */
export function keepSpotOnResize(content: HTMLElement) {
  // Otherwise the browser makes its own adjustment on top of ours.
  const root = document.documentElement;
  root.style.overflowAnchor = 'none';

  // By the time a resize is reported the text has already moved, so note the spot ahead of time.
  let width = content.clientWidth;
  let restore = captureSpot(content);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onScroll = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (content.clientWidth === width) restore = captureSpot(content);
    }, 100);
  };
  const observer = new ResizeObserver(() => {
    if (content.clientWidth === width) return;
    width = content.clientWidth;
    restore?.();
  });
  observer.observe(content);
  window.addEventListener('scroll', onScroll, { passive: true });

  return () => {
    clearTimeout(timer);
    observer.disconnect();
    window.removeEventListener('scroll', onScroll);
    root.style.overflowAnchor = '';
  };
}
