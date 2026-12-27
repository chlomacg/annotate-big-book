export const TUNING = {
  settleMs: 2_000, // scroll must be quiet this long before a position counts
  maxWaitMs: 6_000, // ...but sample at least this often during constant nudging
  maxWordsPerMinute: 800, // faster than this is skimming
  maxStepWords: 600, // farther than this in one step is a jump, however long it took
  confirmSteps: 2, // plausible steps in a row needed before saving
};

export type TrackerState = {
  position: { globalIndex: number; at: number } | null;
  streak: number;
};

export const initialTrackerState: TrackerState = { position: null, streak: 0 };

export function resetTimestamp(state: TrackerState, now: number): TrackerState {
  if (!state.position) return state;
  return { ...state, position: { ...state.position, at: now } };
}

export function jumpToPosition(globalIndex: number, now: number): TrackerState {
  return { position: { globalIndex, at: now }, streak: 0 };
}

export function trackPosition(
  state: TrackerState,
  globalIndex: number,
  now: number,
  wordsBetween: (from: number, to: number) => number,
): { state: TrackerState; save: boolean } {
  const restart = { state: jumpToPosition(globalIndex, now), save: false };
  const { position } = state;

  if (!position) return restart;
  if (globalIndex === position.globalIndex) return { state, save: false };

  if (globalIndex < position.globalIndex) {
    // A short look back keeps your place. A long one starts a new trail.
    const isShort = wordsBetween(globalIndex, position.globalIndex) <= TUNING.maxStepWords;
    return isShort ? { state, save: false } : restart;
  }

  const words = wordsBetween(position.globalIndex, globalIndex);
  const minimumMs = (words / TUNING.maxWordsPerMinute) * 60_000;
  const elapsedMs = now - position.at;

  if (words > TUNING.maxStepWords || elapsedMs < minimumMs) return restart;

  const streak = state.streak + 1;
  return {
    state: { position: { globalIndex, at: now }, streak },
    save: streak >= TUNING.confirmSteps,
  };
}
