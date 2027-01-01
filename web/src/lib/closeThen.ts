import { flushSync } from 'react-dom';

/**
 * Closes a dialog, then scrolls the page or moves focus. An open dialog locks the page, and on closing
 * it hands focus back to where it was, and on iPhones the scroll position too. So either has to wait.
 */
export function closeThen(close: () => void, next: () => void) {
  flushSync(close);
  requestAnimationFrame(next);
}
