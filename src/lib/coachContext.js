import { muscleForLift, normalizeLiftName } from "./muscleMapping";
import { localDayKey } from "./insights";
import { resolveLandmarks } from "./landmarks";

/* The whole log, written out for the coach to read.
 *
 * One person's training history is small — a few hundred sessions of a dozen
 * numbers each — so the coach gets all of it rather than a summary it has to
 * trust. The derived sections (bests, weekly sets) are there because they are
 * what gets asked about, not because the raw log is missing.
 *
 * Plain text, not JSON: it says the same thing in roughly half the tokens.
 */

export const CONTEXT_CHAR_BUDGET = 60000; // ~15k tokens; one call stays cents

export function estOneRm(weight, reps) {
  const w = Number(weight) || 0, r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  return Math.round(w * (1 + r / 30)); // Epley
}

function ymd(date) {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "" : localDayKey(d);
}

function doneSets(exercise) {
  return (exercise.sets || []).filter((s) => (Number(s.weight) || 0) > 0 || (Number(s.reps) || 0) > 0);
}

// Heaviest set ever for each lift, and the best estimated 1RM, which are not
// always the same set — 225x1 and 185x8 belong to different questions.
export function personalBests(sessions) {
  const best = new Map();
  for (const s of sessions || []) {
    for (const e of s.exercises || []) {
      const key = normalizeLiftName(e.selectedLift);
      if (!key) continue;
      for (const st of doneSets(e)) {
        const w = Number(st.weight) || 0, r = Number(st.reps) || 0;
        if (w <= 0 || r <= 0) continue;
        const cur = best.get(key) || { lift: e.selectedLift, weight: 0, reps: 0, date: "", oneRm: 0, oneRmSet: "" };
        if (w > cur.weight) { cur.weight = w; cur.reps = r; cur.date = ymd(s.date); }
        const orm = estOneRm(w, r);
        if (orm > cur.oneRm) { cur.oneRm = orm; cur.oneRmSet = `${w}x${r}`; }
        cur.lift = e.selectedLift;
        best.set(key, cur);
      }
    }
  }
  return [...best.values()].sort((a, b) => b.oneRm - a.oneRm);
}

export function weeklySetsByMuscle(sessions, days = 28, now = Date.now()) {
  const since = now - days * 86400000;
  const counts = {};
  for (const s of sessions || []) {
    if (new Date(s.date).getTime() < since) continue;
    for (const e of s.exercises || []) {
      const m = muscleForLift(e.selectedLift);
      counts[m] = (counts[m] || 0) + doneSets(e).length;
    }
  }
  const weeks = days / 7;
  return Object.entries(counts)
    .map(([muscle, n]) => ({ muscle, perWeek: Math.round((n / weeks) * 10) / 10 }))
    .sort((a, b) => b.perWeek - a.perWeek);
}

function sessionLine(s) {
  const parts = (s.exercises || []).map((e) => {
    const sets = doneSets(e).map((st) => `${Number(st.weight) || 0}x${Number(st.reps) || 0}`).join(",");
    const note = e.notes ? ` (note: ${e.notes})` : "";
    return sets ? `${e.selectedLift} ${sets}${note}` : null;
  }).filter(Boolean);
  if (!parts.length) return null;
  return `${ymd(s.date)} ${s.dayTitle || "Workout"}: ${parts.join("; ")}`;
}

export function buildCoachContext({ sessions = [], profile = {}, landmarkOverrides = {}, today = localDayKey() } = {}) {
  const landmarks = resolveLandmarks(landmarkOverrides);
  const ordered = [...sessions].sort((a, b) => new Date(b.date) - new Date(a.date));
  const out = [];

  out.push("## WHO");
  const who = [`today is ${today}`];
  if (profile.firstName) who.push(`name ${profile.firstName}`);
  if (profile.bodyWeight) who.push(`bodyweight ${profile.bodyWeight} lb`);
  out.push(who.join(", "), "", "## TOTALS");
  if (!ordered.length) {
    out.push("No sessions logged yet.");
    return out.join("\n");
  }
  const last30 = ordered.filter((s) => Date.now() - new Date(s.date).getTime() <= 30 * 86400000).length;
  out.push(`${ordered.length} sessions logged, ${ymd(ordered[ordered.length - 1].date)} to ${ymd(ordered[0].date)}; ${last30} in the last 30 days`);

  out.push("", "## PERSONAL BESTS (heaviest set, and best estimated 1RM by Epley)");
  for (const b of personalBests(ordered)) {
    out.push(`${b.lift}: heaviest ${b.weight}x${b.reps} on ${b.date}; best est 1RM ${b.oneRm} (from ${b.oneRmSet})`);
  }

  out.push("", "## WEEKLY SETS BY MUSCLE (last 28 days; MEV/MAV/MRV marked \"own\" were set by this person, the rest are the app's defaults)");
  for (const { muscle, perWeek } of weeklySetsByMuscle(ordered)) {
    const lm = landmarks[muscle];
    const own = landmarkOverrides && landmarkOverrides[muscle] ? ", own" : "";
    out.push(`${muscle}: ${perWeek}/wk${lm ? ` (MEV ${lm[0]}, MAV ${lm[1]}, MRV ${lm[2]}${own})` : ""}`);
  }

  out.push("", "## FULL SESSION LOG (newest first; weight x reps, lb)");
  const header = out.join("\n").length;
  const lines = [];
  let used = header;
  let dropped = 0;
  for (const s of ordered) {
    const line = sessionLine(s);
    if (!line) continue;
    if (used + line.length > CONTEXT_CHAR_BUDGET) { dropped++; continue; }
    used += line.length + 1;
    lines.push(line);
  }
  out.push(...lines);
  if (dropped) out.push(`[${dropped} older sessions left out to fit; ask and they can be fetched]`);
  return out.join("\n");
}
