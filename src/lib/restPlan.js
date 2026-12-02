import { normalizeLiftName } from "./muscleMapping";

/* Per-exercise rest, and the shape of a set in an exercise.
 *
 * Three kinds of set, by position:
 *   first  — a warmup. Half the rest, because you have barely taxed anything.
 *   middle — the working sets. Full rest.
 *   last   — a drop set. A short breath (15-30s) and a much lighter bar.
 *
 * The base rest comes from the exercise, which the user can change per exercise;
 * these rules shape that base, they do not replace it.
 */

export const WARMUP_FACTOR = 0.5;      // first set rests half as long
export const DROP_REST_SECONDS = 20;   // the 15-30s handoff into the drop set
export const DROP_WEIGHT_FACTOR = 0.7;   // drop set is at least 30% lighter
/* Published warm-up ramps run 40/50/60 (5/3/1) or 40/60/80 (Hevy's default) of the
   working weight. With a single warm-up set the bottom of a ramp is too light to
   prepare you for the top, so take the middle: half. */
export const WARMUP_WEIGHT_FACTOR = 0.5;
export const MIN_REST = 5;
export const MAX_REST = 600;
export const REST_STEP = 15;

export function clampRest(seconds) {
  const n = Math.round(Number(seconds));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_REST, Math.max(MIN_REST, n));
}

// Rest owed after finishing set `setIdx` of `setCount`.
export function restAfterSet(baseRest, setIdx, setCount) {
  const base = clampRest(baseRest);
  if (base <= 0) return 0; // cardio and anything with rest switched off stays off
  const n = Number(setCount) || 0;
  const i = Number(setIdx);
  // The handoff into the drop set wins over the warmup rule, which only matters
  // when there are exactly two sets and set 1 is both the first and second-to-last.
  if (n >= 2 && i === n - 2) return Math.min(base, DROP_REST_SECONDS);
  if (n >= 3 && i === 0) return Math.max(MIN_REST, Math.round(base * WARMUP_FACTOR));
  return base;
}

export function isWarmupSet(setIdx, setCount) { return (Number(setCount) || 0) >= 3 && Number(setIdx) === 0; }
export function isDropSet(setIdx, setCount) { const n = Number(setCount) || 0; return n >= 2 && Number(setIdx) === n - 1; }

// Round down to something loadable, so the cut is always at least what we promise.
function lighterBy(weight, factor) {
  const w = Number(weight) || 0;
  if (w <= 0) return 0;
  const target = w * factor;
  if (target < 5) return Math.round(target * 2) / 2; // light enough that 5lb steps would gut it
  return Math.floor(target / 5) * 5;
}

export function dropSetWeight(weight) { return lighterBy(weight, DROP_WEIGHT_FACTOR); }
export function warmupWeight(weight) { return lighterBy(weight, WARMUP_WEIGHT_FACTOR); }

// The weight to drop from. The heaviest set of a session is the working weight:
// taking the max already steps over that session's own (lighter) drop set.
export function workingWeightOf(sets) {
  const w = (sets || []).map((s) => Number(s && s.weight) || 0).filter((n) => n > 0);
  return w.length ? Math.max(...w) : 0;
}

// What to suggest, given the last session's sets for this lift.
export function suggestedDropWeight(prevSets) { return dropSetWeight(workingWeightOf(prevSets)); }
export function suggestedWarmupWeight(prevSets) { return warmupWeight(workingWeightOf(prevSets)); }

/* ── per-exercise rest the user has chosen, by lift name ─────────────── */

export function restOverrideFor(overrides, liftName) {
  const key = normalizeLiftName(liftName);
  if (!key || !overrides) return null;
  const v = Number(overrides[key]);
  return Number.isFinite(v) && v > 0 ? v : null;
}

// The rest a template exercise should start with: the user's choice, else its own.
export function restForExercise(exercise, overrides) {
  const chosen = restOverrideFor(overrides, (exercise && (exercise.best || exercise.selectedLift)) || "");
  return chosen != null ? chosen : Math.max(0, Math.round(Number(exercise && exercise.rest) || 0));
}

export function setRestOverride(overrides, liftName, seconds) {
  const key = normalizeLiftName(liftName);
  const next = { ...(overrides || {}) };
  if (!key) return next;
  const v = clampRest(seconds);
  if (v <= 0) delete next[key];
  else next[key] = v;
  return next;
}
