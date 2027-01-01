const PLAYED_KEY = 'intro-played-at';
const HOUR = 60 * 60 * 1000;
const LONGEST_WAIT = 3000; // ms, in case the browser pauses the animation

/** Notes that the loading animation is playing now. True if it hadn't played in the past hour. */
function firstInAnHour() {
  try {
    const since = Date.now() - Number(localStorage.getItem(PLAYED_KEY));
    localStorage.setItem(PLAYED_KEY, String(Date.now()));
    return since < 0 || since >= HOUR;
  } catch {
    return false; // Storage is blocked, so don't hold up every visit.
  }
}

/** Resolves when the app may replace the loading screen: at once, or after its animation if that's due. */
export async function introAnimation() {
  const loading = document.getElementById('loading');
  if (!loading || !firstInAnHour()) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Everything but the pulse, which never ends.
  const animations = loading
    .getAnimations({ subtree: true })
    .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime));
  await Promise.race([
    Promise.allSettled(animations.map((animation) => animation.finished)),
    new Promise((resolve) => setTimeout(resolve, LONGEST_WAIT)),
  ]);
}
