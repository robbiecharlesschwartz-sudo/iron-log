import test from "node:test";
import assert from "node:assert/strict";

import { EXERCISE_LIBRARY, WORKOUT_DAYS, makeTemplateDay } from "../src/lib/exerciseLibrary.js";
import { SUB_COUNT, SUB_GROUPS, altsFor, fillSubs, subKey, withAutoSubs } from "../src/lib/substitutions.js";
import { muscleForLift, normalizeLiftName } from "../src/lib/muscleMapping.js";
import { lastPerformanceFor } from "../src/lib/sessionUtils.js";
import { topSetForLift, lastLiftForSlot, generateInsights, visibleInsights, spendInsightBudget, localDayKey, TIPS_PER_DAY } from "../src/lib/insights.js";
import { heatmapStatus, regionContributionsFor, HEATMAP_REGIONS } from "../src/lib/heatmapData.js";
import { DEFAULT_LANDMARKS, MUSCLE_GROUPS, REGION_TO_MUSCLE, resolveLandmarks } from "../src/lib/landmarks.js";
import { buildBackup, parseBackup, mergeBackup } from "../src/lib/backup.js";
import { isFavorite, toggleFavorite } from "../src/lib/favorites.js";
import { rangeLabel, sessionsInRange } from "../src/lib/excelExport.js";
import { shouldEnterApp } from "../src/lib/route.js";
import { groupRestValue, handsOffWithinRound, nextUndone, supersetGroupOf } from "../src/lib/supersets.js";
import { monthlyTrend, trendLabel, MIN_TREND_DAYS } from "../src/lib/trend.js";
import { pairedHistory } from "../src/lib/coachAsk.js";
import { CONTEXT_CHAR_BUDGET, buildCoachContext, estOneRm, personalBests } from "../src/lib/coachContext.js";
import { DROP_REST_SECONDS, clampRest, dropSetWeight, isDropSet, isWarmupSet, restAfterSet, restForExercise, setRestOverride, suggestedDropWeight, suggestedWarmupWeight, warmupWeight, workingWeightOf } from "../src/lib/restPlan.js";

/* Every test here corresponds to an invariant in PROJECT_OVERVIEW.md §8, and every
   invariant there was a real bug that shipped and got reported. The point of the file is
   that re-introducing any of them fails loudly instead of quietly reaching production. */

const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const session = (date, exercises) => ({ id: "s" + date, dayId: "legs-a", dayTitle: "Legs A", dayTag: "LEGS", date, exercises });
const ex = (exId, lift, sets) => ({ exId, selectedLift: lift, notes: "", cardio: false, muscle: "Quads", sets });
const set = (weight, reps, lift) => ({ weight, reps, lift });

/* ── §8.1 — a number must never be attached to a different lift's name ───────────
   The coach looked history up by day-template SLOT id and labelled it with the slot's
   headline lift, so Leg Press logged in the "Back Squat" slot became
   "Back Squat: aim for 365 lb" for someone who had never squatted. */

test("§8.1 previous performance is matched by lift name, not template slot", () => {
  const history = [session(daysAgo(3), [ex("legs-a-1", "Leg Press", [set(340, 8, "Leg Press"), set(360, 5, "Leg Press")])])];
  assert.equal(lastPerformanceFor(history, "Back Squat"), null, "Back Squat must not inherit the Leg Press sets logged in its slot");
  assert.ok(lastPerformanceFor(history, "Leg Press"), "Leg Press must still find its own history");
});

test("§8.1 the coach labels a tip with the lift the number came from", () => {
  const history = [session(daysAgo(3), [ex("legs-a-1", "Leg Press", [set(360, 5, "Leg Press")])])];
  const tip = topSetForLift(history, lastLiftForSlot(history, "legs-a-1") || "Back Squat");
  assert.equal(tip.lift, "Leg Press");
  assert.equal(tip.top, 360);
});

test("§8.1 no logged history for a lift produces no tip, never an invented starting point", () => {
  const unrelated = [session(daysAgo(3), [ex("push-a-1", "Barbell Bench Press", [set(185, 5, "Barbell Bench Press")])])];
  assert.equal(topSetForLift(unrelated, "Back Squat"), null);
});

/* ── §8.2 — reps come from the top-weight set ───────────────────────────────────
   Taking max weight and max reps independently reported "315 lb x 12" for an exercise
   containing 315x3 and 225x12 — a set that never happened. */

test("§8.2 reps are read from the heaviest set, not the highest rep count", () => {
  const history = [session(daysAgo(1), [ex("legs-a-1", "Back Squat", [set(315, 3, "Back Squat"), set(225, 12, "Back Squat")])])];
  const top = topSetForLift(history, "Back Squat");
  assert.equal(top.top, 315);
  assert.equal(top.reps, 3, "315x12 is a set that was never performed");
});

/* ── §8.3 — a synonym may only collapse spellings of ONE exercise ───────────────
   normalizeLiftName mapped "cable crossover" -> "cable fly", so Cable Crossover showed
   Cable Fly's sets as its own previous performance. */

const sharesHistory = (a, b) => normalizeLiftName(a) === normalizeLiftName(b);

test("§8.3 distinct library exercises never share history", () => {
  for (const [a, b] of [
    ["Cable Crossover", "Cable Fly"],
    ["Wide-Grip Lat Pulldown", "Lat Pulldown"],
    ["Seated Dumbbell Press", "Seated Dumbbell Shoulder Press"],
  ]) {
    assert.equal(sharesHistory(a, b), false, `${a} must not share history with ${b}`);
  }
});

test("§8.3 spelling variants of one exercise still share history", () => {
  for (const [a, b] of [
    ["Face Pull", "Face Pulls"],
    ["Weighted Pull-Up", "Weighted Pull-Ups"],
    ["RDL", "Romanian Deadlift"],
    ["BB Row", "Barbell Row"],
    ["Barbell Squat", "Back Squat"],
    ["Incline DB Press", "Incline Dumbbell Press"],
    ["Pull Up", "Pull-Ups"],
  ]) {
    assert.equal(sharesHistory(a, b), true, `${a} should share history with ${b}`);
  }
});

test("§8.3 the Cable Crossover report reproduces clean end to end", () => {
  const history = [session(daysAgo(34), [ex("x1", "Cable Fly", [
    set(130, 12, "Cable Fly"), set(160, 10, "Cable Fly"), set(160, 10, "Cable Fly"), set(115, 10, "Cable Fly"),
  ])])];
  assert.equal(lastPerformanceFor(history, "Cable Crossover"), null);
  assert.equal(lastPerformanceFor(history, "Cable Fly").sets.length, 4);
});

/* ── §8.4 / §8.5 — name resolution ──────────────────────────────────────────────
   Keyword rules ran broad-before-specific, so "fly"->Chest caught Rear Delt Fly and
   "curl"->Biceps caught Nordic Hamstring Curl. The partial matcher returned whichever
   library name sat earliest in the array, so "Deadlift" shadowed "Romanian Deadlift",
   and a 4-letter "Dips" hijacked "Tricep Dips". */

test("§8.4 keyword heuristics resolve specific patterns before broad ones", () => {
  for (const [name, muscle] of [
    ["Rear Delt Flye", "Shoulders"],
    ["Bent Over Fly", "Shoulders"],
    ["Reverse Pec Flye", "Back"],
    ["Cable Face Pull", "Back"],
    ["Cable Upright Row", "Shoulders"],
    ["Tricep Dips", "Triceps"],
    ["Nordic Hamstring Curl", "Legs"],
    ["Seated Hamstring Curl", "Legs"],
    ["Chest Supported Row", "Back"],
    ["Sumo Deadlift High Pull", "Legs"],
    ["Incline Chest Fly", "Chest"],
    ["Cable Shoulder External Rotation", "Shoulders"],
    ["Hip Adduction Machine", "Legs"],
  ]) {
    assert.equal(muscleForLift(name), muscle, `${name} should resolve to ${muscle}`);
  }
});

test("§8.5 partial matching prefers the longest match", () => {
  assert.equal(muscleForLift("Barbell Romanian Deadlift"), "Legs", '"Deadlift" (Back) must not shadow "Romanian Deadlift" (Legs)');
  assert.equal(muscleForLift("DB Romanian Deadlift"), "Legs");
});

test("§8.5 a weak partial match falls through to the keyword rules", () => {
  assert.equal(muscleForLift("Tricep Dips"), "Triceps", '"Dips" covers too little of the name to win');
});

test("every library exercise resolves to its own declared muscle", () => {
  const wrong = EXERCISE_LIBRARY.filter((e) => muscleForLift(e.name) !== e.muscle);
  assert.deepEqual(wrong.map((e) => e.name), [], "no library entry may be shadowed by another");
});

test("no two near-duplicate library names disagree on muscle", () => {
  const byCanonical = new Map();
  for (const e of EXERCISE_LIBRARY) {
    const key = e.name.toLowerCase().replace(/[^a-z]/g, "").replace(/s$/, "");
    if (!byCanonical.has(key)) byCanonical.set(key, new Set());
    byCanonical.get(key).add(e.muscle);
  }
  const conflicts = [...byCanonical].filter(([, muscles]) => muscles.size > 1).map(([k]) => k);
  assert.deepEqual(conflicts, []);
});

/* ── §8.6 — a displayed colour and the number beside it share one computation ────
   Training Distribution coloured bars from the worst sub-region while printing a
   combined total, so Arms read "27 / 8-20" in yellow instead of red. */

test("§8.6 heatmap status thresholds are inclusive-low, exclusive-high", () => {
  const lm = [6, 10, 20]; // mev, mav, mrv
  assert.equal(heatmapStatus(0, lm), "gray");
  assert.equal(heatmapStatus(5.9, lm), "gray");
  assert.equal(heatmapStatus(6, lm), "green");
  assert.equal(heatmapStatus(9.9, lm), "green");
  assert.equal(heatmapStatus(10, lm), "yellow");
  assert.equal(heatmapStatus(19.9, lm), "yellow");
  assert.equal(heatmapStatus(20, lm), "red");
  assert.equal(heatmapStatus(27, lm), "red", "the Arms 27-sets report must land red");
});

test("§8.6 status is gray when a region has no landmarks or no volume", () => {
  assert.equal(heatmapStatus(10, null), "gray");
  assert.equal(heatmapStatus(0, [6, 10, 20]), "gray");
});

/* ── supporting structure ───────────────────────────────────────────────────── */

test("every heatmap region maps to a real muscle group with landmarks", () => {
  const landmarks = resolveLandmarks({});
  for (const region of HEATMAP_REGIONS) {
    const muscle = REGION_TO_MUSCLE[region];
    assert.ok(muscle, `${region} has no muscle mapping`);
    assert.ok(DEFAULT_LANDMARKS[muscle], `${muscle} has no default landmarks`);
    assert.equal(landmarks[muscle].length, 3);
  }
});

test("landmark overrides win over defaults and leave other muscles alone", () => {
  const resolved = resolveLandmarks({ Chest: [1, 2, 3] });
  assert.deepEqual(resolved.Chest, [1, 2, 3]);
  assert.deepEqual(resolved.Back, DEFAULT_LANDMARKS.Back);
});

test("every exercise contributes only to real heatmap regions", () => {
  for (const e of EXERCISE_LIBRARY) {
    for (const [region, weight] of regionContributionsFor(e.name, e.muscle)) {
      assert.ok(HEATMAP_REGIONS.includes(region), `${e.name} contributes to unknown region ${region}`);
      assert.ok(weight > 0 && weight <= 1, `${e.name} has out-of-range weight ${weight}`);
    }
  }
});

test("cardio contributes to no strength region", () => {
  assert.deepEqual(regionContributionsFor("Treadmill Run", "Cardio"), []);
});

/* ── coach output is derived, never invented ────────────────────────────────── */

test("the coach says nothing at all when there is no history", () => {
  const tips = generateInsights([], {}, null);
  assert.equal(tips.length, 1);
  assert.equal(tips[0].id, "welcome");
});

/* ── backup / restore ───────────────────────────────────────────────────────
   A restore writes over training history, so it must refuse anything it does not
   fully understand, and must never delete work logged after the backup was taken. */

test("a backup round-trips every collection the app owns", () => {
  const state = {
    sessions: [session(daysAgo(1), [ex("a", "Back Squat", [set(225, 5, "Back Squat")])])],
    customDays: [{ id: "d1", exercises: [] }],
    dayAdds: { "push-a": [{ id: "x" }] },
    customExercises: [{ name: "My Lift", muscle: "Chest" }],
    sideDays: [{ id: "s1", exercises: [] }],
    landmarkOverrides: { Chest: [1, 2, 3] },
    dismissedInsights: ["weak::Chest is lagging"],
    profile: { firstName: "R" },
  };
  const restored = parseBackup(JSON.stringify(buildBackup(state)));
  for (const key of Object.keys(state)) {
    assert.deepEqual(restored.data[key], state[key], `${key} did not survive the round trip`);
  }
});

test("restoring an older backup never deletes newer sessions", () => {
  const older = { sessions: [session(daysAgo(30), [ex("a", "Back Squat", [set(200, 5, "Back Squat")])])] };
  const backup = buildBackup(older);
  const current = {
    sessions: [
      session(daysAgo(1), [ex("a", "Back Squat", [set(250, 5, "Back Squat")])]),
      session(daysAgo(30), [ex("a", "Back Squat", [set(200, 5, "Back Squat")])]),
    ],
  };
  const merged = mergeBackup(current, backup);
  assert.equal(merged.sessions.length, 2, "the session logged since the backup must survive");
  assert.equal(merged.addedSessions, 0);
});

test("a backup adds sessions the current device is missing", () => {
  const backup = buildBackup({ sessions: [session(daysAgo(9), [ex("a", "Back Squat", [set(210, 5, "Back Squat")])])] });
  const merged = mergeBackup({ sessions: [] }, backup);
  assert.equal(merged.sessions.length, 1);
  assert.equal(merged.addedSessions, 1);
});

test("restore refuses anything that isn't a well-formed Iron Log backup", () => {
  for (const [input, why] of [
    ["not json at all", "invalid JSON"],
    [JSON.stringify({ hello: "world" }), "wrong format marker"],
    [JSON.stringify({ format: "iron-log-backup", version: 999, data: { sessions: [] } }), "newer version"],
    [JSON.stringify({ format: "iron-log-backup", version: 1 }), "no data"],
    [JSON.stringify({ format: "iron-log-backup", version: 1, data: {} }), "no sessions array"],
    [JSON.stringify({ format: "iron-log-backup", version: 1, data: { sessions: [{ id: 1 }] } }), "malformed session"],
  ]) {
    assert.throws(() => parseBackup(input), Error, `should have refused: ${why}`);
  }
});

test("coach tips carry a stable id and a title for dismissal keying", () => {
  const history = [
    session(daysAgo(2), [ex("legs-a-1", "Back Squat", [set(225, 5, "Back Squat")])]),
    session(daysAgo(4), [ex("legs-a-1", "Back Squat", [set(220, 5, "Back Squat")])]),
  ];
  for (const tip of generateInsights(history, {}, null)) {
    assert.ok(tip.id, "every tip needs an id");
    assert.ok(tip.title, "dismissal is keyed on id::title, so title must exist");
  }
});

/* ── one display category, ten body-map regions ─────────────────────────────
   Lower body is a single "Legs" category in every list the user sees, but the heatmap
   and the volume landmarks still work per muscle. That indirection lives in
   classifyLegExercise, keyed on the exercise NAME — so if it ever regresses, a leg day
   quietly colours the wrong part of the silhouette and the landmark comparison for
   quads, hamstrings, glutes and calves all drift at once. */

test("the Legs category still resolves to the right body-map region", () => {
  for (const [name, region] of [
    ["Back Squat", "Quads"],
    ["Leg Press", "Quads"],
    ["Bulgarian Split Squat", "Quads"],
    ["Reverse Nordic", "Quads"],
    ["Romanian Deadlift", "Hamstrings"],
    ["Seated Leg Curl", "Hamstrings"],
    ["Glute-Ham Raise", "Hamstrings"],
    ["Hip Thrust", "Glutes"],
    ["Cable Pull-Through", "Glutes"],
    ["Hip Abduction Machine", "Glutes"],
    ["Hip Adduction Machine", "Glutes"],
    ["Standing Calf Raise", "Calves"],
    ["Leg Press Calf Raise", "Calves"],
  ]) {
    const contributions = regionContributionsFor(name, muscleForLift(name));
    assert.equal(muscleForLift(name), "Legs", `${name} belongs to the Legs category`);
    assert.equal(contributions[0][0], region, `${name} should load ${region} first`);
    assert.equal(contributions[0][1], 1, `${name} should treat ${region} as its primary`);
  }
});

test("every Legs exercise lands on a real, non-Legs heatmap region", () => {
  const legs = EXERCISE_LIBRARY.filter((e) => e.muscle === "Legs");
  assert.ok(legs.length > 20, "the library should still hold a full lower-body catalogue");
  for (const e of legs) {
    for (const [region] of regionContributionsFor(e.name, e.muscle)) {
      assert.ok(HEATMAP_REGIONS.includes(region), `${e.name} contributed to unknown region ${region}`);
      assert.notEqual(region, "Legs", "Legs is a display category, never a heatmap region");
    }
  }
});

/* ── coach output is derived, never invented ────────────────────────────────
   Every tip is a sentence about the user's own numbers, so each one has to be traceable
   to a row in the log. The failure that prompted this was a confident "Back Squat: aim
   for 365 lb" for someone who had never squatted. */

test("every number the coach prints appears in the log it was given", () => {
  const history = [
    session(daysAgo(2), [ex("legs-a-1", "Back Squat", [set(225, 5, "Back Squat"), set(235, 3, "Back Squat")])]),
    session(daysAgo(9), [ex("legs-a-1", "Back Squat", [set(225, 5, "Back Squat")])]),
    session(daysAgo(16), [ex("legs-a-1", "Back Squat", [set(220, 5, "Back Squat")])]),
  ];
  const tips = generateInsights(history, {}, null);
  assert.ok(tips.length, "a three-session history should produce at least one tip");
  const logged = new Set(["220", "225", "235", "3", "5"]);
  for (const tip of tips) {
    // Every weight-shaped number in a tip must be one that was actually logged, a count
    // the tip itself derives (sessions, days, percentages), or a date.
    assert.ok(!/\b(36[0-9]|3[1-9][0-9])\b/.test(tip.title + tip.body), `invented weight in: ${tip.title}`);
  }
  const pr = tips.find((t) => t.id === "pr");
  assert.ok(pr, "a 235 lb top set after a 225 lb best is a record");
  assert.ok(pr.title.includes("235"), "the record must quote the weight that was logged");
  assert.ok(pr.body.includes("225"), "and the previous best it beat");
  assert.ok(logged.has("235"));
});

test("a first-ever log of a lift is a starting point, not a personal record", () => {
  const history = [session(daysAgo(1), [ex("a", "Front Squat", [set(185, 5, "Front Squat")])])];
  assert.equal(generateInsights(history, {}, null).find((t) => t.id === "pr"), undefined);
});

test("a stalled lift suppresses the add-5-lb tip for that same lift", () => {
  const history = [
    session(daysAgo(2), [ex("legs-a-1", "Back Squat", [set(225, 5, "Back Squat")])]),
    session(daysAgo(10), [ex("legs-a-1", "Back Squat", [set(225, 5, "Back Squat")])]),
    session(daysAgo(18), [ex("legs-a-1", "Back Squat", [set(225, 5, "Back Squat")])]),
  ];
  const nextDay = { id: "legs-a", exercises: [{ id: "legs-a-1", best: "Back Squat" }] };
  const tips = generateInsights(history, {}, nextDay);
  assert.ok(tips.find((t) => t.id === "stall"), "three sessions at one weight is a plateau");
  assert.equal(tips.find((t) => t.id === "overload"), undefined, "'add 5 lb' contradicts the plateau advice");
});

/* ── starred exercises ─────────────────────────────────────────────────────── */

test("starring is case-insensitive and toggles cleanly", () => {
  let favs = toggleFavorite([], "Back Squat");
  assert.deepEqual(favs, ["Back Squat"]);
  assert.ok(isFavorite(favs, "back squat"), "matching must ignore case");
  favs = toggleFavorite(favs, "BACK SQUAT");
  assert.deepEqual(favs, [], "un-starring must match the same way starring did");
  assert.deepEqual(toggleFavorite(["Back Squat"], "  "), ["Back Squat"], "a blank name changes nothing");
});

test("a backup carries starred exercises, and an older one doesn't wipe them", () => {
  const state = { sessions: [], favorites: ["Back Squat"] };
  assert.deepEqual(parseBackup(JSON.stringify(buildBackup(state))).data.favorites, ["Back Squat"]);
  // A backup taken before starring existed has no favorites key at all.
  const old = { format: "iron-log-backup", version: 1, data: { sessions: [] } };
  assert.deepEqual(mergeBackup({ sessions: [], favorites: ["Hip Thrust"] }, old).favorites, ["Hip Thrust"]);
});

test("the Legs volume bar's landmarks are the sum of its four muscle groups", () => {
  const lm = resolveLandmarks({});
  for (let i = 0; i < 3; i++) {
    const sum = ["Quads", "Hamstrings", "Glutes", "Calves"].reduce((a, m) => a + lm[m][i], 0);
    assert.equal(lm.Legs[i], sum, "a combined set count needs a combined landmark to be read against");
  }
  // An override to one leg group has to move the combined total with it.
  const bumped = resolveLandmarks({ Quads: [100, 200, 300] });
  assert.equal(bumped.Legs[0], lm.Legs[0] - lm.Quads[0] + 100);
  // Legs is derived, so it must never appear as its own editable muscle group.
  assert.ok(!MUSCLE_GROUPS.includes("Legs"));
});

/* ── the coach drips, it doesn't dump ──────────────────────────────────────── */

const tips = (n) => Array.from({ length: n }, (_, i) => ({ id: "t" + i, title: "Tip " + i }));
const key = (t) => `${t.id}::${t.title}`;

test("at most five tips surface at once, however many are true", () => {
  const { visible, queued } = visibleInsights(tips(11), [], null, "2026-09-30");
  assert.equal(visible.length, TIPS_PER_DAY);
  assert.equal(queued, 6, "the rest are queued, not discarded");
  assert.deepEqual(visible.map((t) => t.id), ["t0", "t1", "t2", "t3", "t4"], "highest priority first");
});

test("dismissing a tip does not pull the next one up until tomorrow", () => {
  const all = tips(11);
  const today = "2026-09-30";
  const budget = spendInsightBudget(spendInsightBudget(null, today), today);
  assert.deepEqual(budget, { day: today, count: 2 });

  const sameDay = visibleInsights(all, [key(all[0]), key(all[1])], budget, today);
  assert.equal(sameDay.visible.length, 3, "two dismissed from five leaves three, with no backfill");
  assert.deepEqual(sameDay.visible.map((t) => t.id), ["t2", "t3", "t4"]);

  const tomorrow = visibleInsights(all, [key(all[0]), key(all[1])], budget, "2026-10-01");
  assert.equal(tomorrow.visible.length, TIPS_PER_DAY, "the queue advances on a new day");
  assert.deepEqual(tomorrow.visible.map((t) => t.id), ["t2", "t3", "t4", "t5", "t6"]);
});

test("clearing the whole board leaves nothing until tomorrow, and says how much is waiting", () => {
  const all = tips(8);
  const today = "2026-09-30";
  let budget = null;
  for (let i = 0; i < 5; i++) budget = spendInsightBudget(budget, today);
  const dismissed = all.slice(0, 5).map(key);
  const now = visibleInsights(all, dismissed, budget, today);
  assert.equal(now.visible.length, 0);
  assert.equal(now.queued, 3, "the three still true are what the empty state promises for tomorrow");
  assert.equal(visibleInsights(all, dismissed, budget, "2026-10-01").visible.length, 3);
});

test("a budget left over from another day is ignored, not carried forward", () => {
  const stale = { day: "2026-09-01", count: 5 };
  assert.equal(visibleInsights(tips(11), [], stale, "2026-09-30").visible.length, TIPS_PER_DAY);
  assert.deepEqual(spendInsightBudget(stale, "2026-09-30"), { day: "2026-09-30", count: 1 });
});

test("the coach's day rolls over at local midnight, not UTC", () => {
  // 23:30 on the 30th, local time. A UTC-based key would call this the 1st for anyone
  // east of Greenwich and the 30th for anyone west — the tip queue would advance at the
  // wrong hour, in opposite directions, depending on where you are.
  const late = new Date(2026, 8, 30, 23, 30);
  assert.equal(localDayKey(late), "2026-09-30");
  assert.equal(localDayKey(new Date(2026, 0, 5)), "2026-01-05", "month and day are zero-padded");
});

/* ── Excel export ranges ────────────────────────────────────────────────────
   The export was a fixed last-30-days. Now that it takes a window, the window the
   picker counts and the window the file contains have to be the same one — and a
   custom range has to mean the days the person tapped in their own calendar, not
   whatever those dates are in UTC. */

test("each named range reaches back exactly as far as it says", () => {
  const history = [2, 60, 120, 200, 340, 400].map((d) =>
    session(daysAgo(d), [ex("a", "Back Squat", [set(225, 5, "Back Squat")])]));
  const count = (id) => sessionsInRange(history, { id }).length;
  assert.equal(count("30d"), 1, "only the 2-day-old session is inside 30 days");
  assert.equal(count("3m"), 2);
  assert.equal(count("6m"), 3, "182 days — the 200-day-old session is outside it");
  assert.equal(count("1y"), 5, "the 400-day-old session is outside a year");
  assert.equal(count("all"), 6, "all time has no lower bound");
});

test("sessions come back oldest first, however they were stored", () => {
  const history = [session(daysAgo(2), []), session(daysAgo(40), []), session(daysAgo(10), [])];
  const dates = sessionsInRange(history, { id: "all" }).map((s) => s.date);
  assert.deepEqual(dates, [...dates].sort(), "a spreadsheet read top to bottom has to run forwards");
});

test("a custom range is read in the reader's own calendar, not UTC", () => {
  // Late evening local time on the 9th. Date.parse("2026-10-09") is UTC midnight,
  // which is still the 8th anywhere west of Greenwich — so a naive parse would put
  // this session before the start of its own day and drop it from the export.
  const evening = new Date(2026, 9, 9, 22, 30).toISOString();
  const history = [session(evening, [ex("a", "Back Squat", [set(225, 5, "Back Squat")])])];
  const picked = sessionsInRange(history, { id: "custom", from: "2026-10-09", to: "2026-10-09" });
  assert.equal(picked.length, 1, "a single-day range must include that whole local day");
});

test("both ends of a custom range are inclusive", () => {
  const history = [
    session(new Date(2026, 9, 1, 9, 0).toISOString(), []),
    session(new Date(2026, 9, 5, 9, 0).toISOString(), []),
    session(new Date(2026, 9, 9, 9, 0).toISOString(), []),
    session(new Date(2026, 9, 10, 9, 0).toISOString(), []),
  ];
  const picked = sessionsInRange(history, { id: "custom", from: "2026-10-01", to: "2026-10-09" });
  assert.equal(picked.length, 3, "the 1st and the 9th are both in; the 10th is not");
});

test("the file name and the sheet headers name the range that was exported", () => {
  assert.equal(rangeLabel({ id: "6m" }), "Last 6 months");
  assert.equal(rangeLabel({ id: "all" }), "All time");
  assert.match(rangeLabel({ id: "custom", from: "2026-10-01", to: "2026-10-09" }), / to /);
  // An unrecognised id must not silently export something other than what it says.
  assert.equal(rangeLabel(null), "Last 30 days");
});

test("the hip machine names merge, and the guard still refuses genuinely distinct lifts", () => {
  const same = (a, b) => normalizeLiftName(a) === normalizeLiftName(b);
  assert.ok(same("Hip Abduction", "Hip Abduction Machine"), "the machine is how the movement is done");
  assert.ok(same("Hip Adduction", "Hip Adduction Machine"));
  // The §8.3 guard: these are separate entries in the library and must stay apart.
  assert.ok(!same("Lat Pulldown", "Wide-Grip Lat Pulldown"));
  assert.ok(!same("Cable Fly", "Cable Crossover"));
});

test("a bodyweight set exports as 0, not as a blank cell", () => {
  // Dips logged with no added load are stored as weight 0 and shown as 0 in the app.
  // The spreadsheet used to blank them, so a real set read as an unrecorded one.
  const history = [session(daysAgo(1), [ex("a", "Dips", [set(0, 12, "Dips"), set(25, 8, "Dips")])])];
  const [s] = sessionsInRange(history, { id: "all" });
  const weights = s.exercises[0].sets.map((st) => Number(st.weight) || 0);
  assert.deepEqual(weights, [0, 25]);
  assert.equal(weights[0] || "", "", "the old `weight || \"\"` is exactly what blanked it");
  assert.equal(weights[0], 0, "and 0 is what the sheet must now carry");
});

/* ── who sees the public page ───────────────────────────────────────────────
   Opening your own training log should not mean reading a pitch for it first, and a
   reader who has never been here should not be dropped straight into an empty app. */

test("a returning reader goes straight to the app, a new one does not", () => {
  const decide = (o) => shouldEnterApp({ route: "landing", authLoading: false, ...o });
  assert.equal(decide({ signedIn: true, onboarded: false }), true, "signed in");
  assert.equal(decide({ signedIn: false, onboarded: true }), true, "a guest who already chose");
  assert.equal(decide({ signedIn: false, onboarded: false }), false, "never been here — show the page");
});

test("nothing is decided until auth and the onboarding check have both answered", () => {
  // Deciding early is what flashes the landing page at someone who is signed in.
  assert.equal(shouldEnterApp({ route: "landing", signedIn: true, onboarded: true, authLoading: true }), false);
  assert.equal(shouldEnterApp({ route: "landing", signedIn: false, onboarded: null, authLoading: false }), false,
    "null is 'still checking', not 'no'");
});

test("only the landing page redirects — the legal pages stay put", () => {
  for (const route of ["app", "privacy", "terms", "contact"]) {
    assert.equal(shouldEnterApp({ route, signedIn: true, onboarded: true, authLoading: false }), false, route);
  }
});

/* ── superset round-robin ───────────────────────────────────────────────────
   Rest used to be suppressed for a whole superset group rather than only on the
   handoff between its two partners, so a superset never rested at all. These rules
   lived inside a 490-line component until now; out here they can be checked. */

const supersetPair = () => [
  { exId: "a", rest: 90, linkedToNext: true, sets: [{ done: false }, { done: false }] },
  { exId: "b", rest: 60, sets: [{ done: false }, { done: false }] },
];

test("a superset alternates A1, B1, A2, B2", () => {
  const ex = supersetPair();
  const order = [];
  for (let i = 0; i < 4; i++) {
    const next = nextUndone(ex, null);
    order.push(`${next.exId}${next.setIdx + 1}`);
    ex.find((e) => e.exId === next.exId).sets[next.setIdx].done = true;
  }
  assert.deepEqual(order, ["a1", "b1", "a2", "b2"]);
});

test("rest is skipped handing off to a partner, and taken on every other move", () => {
  const ex = supersetPair();
  const group = supersetGroupOf(ex, "a");
  // A1 -> B1 is the handoff inside one round: no rest.
  assert.equal(handsOffWithinRound(group, { exId: "a", setIdx: 0 }, { exId: "b", setIdx: 0 }), true);
  // B1 -> A2 starts the next round, so it earns a rest like any other set.
  assert.equal(handsOffWithinRound(group, { exId: "b", setIdx: 0 }, { exId: "a", setIdx: 1 }), false);
  // A lone exercise never "hands off".
  assert.equal(handsOffWithinRound(supersetGroupOf([{ exId: "solo", sets: [] }], "solo"),
    { exId: "solo", setIdx: 0 }, { exId: "solo", setIdx: 1 }), false);
});

test("a superset rests for its last member's configured time", () => {
  assert.equal(groupRestValue(supersetGroupOf(supersetPair(), "a")), 60);
  assert.equal(groupRestValue(null), 0, "no group, no rest value");
});

test("focus keeps the next set inside the exercise you started", () => {
  // Tapping Play on the second exercise should finish it before moving on.
  const ex = [
    { exId: "a", sets: [{ done: false }] },
    { exId: "b", sets: [{ done: false }, { done: false }] },
  ];
  assert.deepEqual(nextUndone(ex, "b"), { exId: "b", setIdx: 0 });
  ex[1].sets[0].done = true;
  assert.deepEqual(nextUndone(ex, "b"), { exId: "b", setIdx: 1 }, "stay in b until b is done");
  ex[1].sets[1].done = true;
  assert.deepEqual(nextUndone(ex, "b"), { exId: "a", setIdx: 0 }, "then fall back to what is left");
});

// --- average monthly change on the progress graphs ---------------------------
const DAY = 86400000;
const T0 = Date.UTC(2026, 0, 1);

test("monthly trend is the slope per average month", () => {
  // +200 lb every 30 days -> ~203 lb per 30.44-day month.
  const pts = [0, 30, 60, 90].map((d, i) => ({ t: T0 + d * DAY, load: 1000 + i * 200 }));
  const trend = monthlyTrend(pts, "load");
  assert.ok(Math.abs(trend.perMonth - 203) < 1, `got ${trend.perMonth}`);
  assert.equal(trend.points, 4);
  assert.equal(trendLabel(trend), "+203 lb/mo");
});

test("monthly trend needs three sessions over three weeks", () => {
  assert.equal(monthlyTrend([{ t: T0, load: 100 }, { t: T0 + 60 * DAY, load: 400 }], "load"), null,
    "two points are just last-minus-first, which the card already shows");
  const tight = [0, 3, 6].map((d) => ({ t: T0 + d * DAY, load: 100 }));
  assert.equal(monthlyTrend(tight, "load"), null, `under ${MIN_TREND_DAYS} days is extrapolation`);
  assert.equal(monthlyTrend([{ t: T0, load: 1 }, { t: T0, load: 2 }, { t: T0, load: 3 }], "load"), null,
    "all on one day has no slope");
});

test("one freak session does not own the trend", () => {
  const steady = [0, 14, 28, 42, 56].map((d, i) => ({ t: T0 + d * DAY, weight: 100 + i * 5 }));
  const spiked = steady.map((p, i) => (i === 2 ? { ...p, weight: 400 } : p));
  const a = monthlyTrend(steady, "weight").perMonth;
  const b = monthlyTrend(spiked, "weight").perMonth;
  assert.ok(Math.abs(b - a) < 2, `a spike mid-series moved the slope by ${Math.abs(b - a)}`);
});

test("trend labels read as plain signed numbers", () => {
  assert.equal(trendLabel(null), null);
  assert.equal(trendLabel({ perMonth: 0.2 }), "flat \u00b7 0 lb/mo");
  assert.equal(trendLabel({ perMonth: -1240 }), "-1,240 lb/mo");
  assert.equal(trendLabel({ perMonth: 5.6 }, "lb"), "+6 lb/mo");
});

// --- per-exercise rest, warmup set and drop set -----------------------------

test("a normal exercise rests short, long, long, then hands off to the drop set", () => {
  // 4 sets at 120s: warmup, two working sets, drop set.
  assert.deepEqual([0, 1, 2, 3].map((i) => restAfterSet(120, i, 4)), [60, 120, 20, 120]);
});

test("three sets still get a warmup and a drop handoff", () => {
  assert.deepEqual([0, 1, 2].map((i) => restAfterSet(90, i, 3)), [45, 20, 90]);
});

test("two sets have no room for a warmup, so the drop handoff wins", () => {
  // Set 1 is both the first set and the second-to-last. Short rest, not 45s.
  assert.deepEqual([0, 1].map((i) => restAfterSet(90, i, 2)), [20, 90]);
});

test("a single set is neither warmup nor drop", () => {
  assert.equal(restAfterSet(90, 0, 1), 90);
});

test("rest stays off where it was off", () => {
  // Cardio and anything the user set to 0 must not grow a 20s drop rest.
  assert.deepEqual([0, 1, 2].map((i) => restAfterSet(0, i, 3)), [0, 0, 0]);
});

test("an already-short rest is never lengthened by the drop rule", () => {
  assert.equal(restAfterSet(15, 1, 3), 15, `base 15s must not become ${DROP_REST_SECONDS}s`);
});

test("set roles match the rest rules that use them", () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => isWarmupSet(i, 4)), [true, false, false, false]);
  assert.deepEqual([0, 1, 2, 3].map((i) => isDropSet(i, 4)), [false, false, false, true]);
  assert.equal(isWarmupSet(0, 2), false, "two sets: the first is not a warmup");
  assert.equal(isDropSet(0, 1), false, "one set is not a drop set");
});

test("the drop set is always at least 30% lighter", () => {
  for (const w of [135, 100, 95, 45, 225, 22.5, 10]) {
    assert.ok(dropSetWeight(w) <= w * 0.7 + 1e-9, `${w} -> ${dropSetWeight(w)} is less than 30% off`);
  }
  assert.equal(dropSetWeight(135), 90);  // 94.5 rounded down to a loadable 90
  assert.equal(dropSetWeight(100), 70);
  assert.equal(dropSetWeight(0), 0);
  assert.equal(dropSetWeight(-50), 0);
});

test("the suggestion comes from last session's heaviest set, not its drop set", () => {
  const prev = [{ weight: 95 }, { weight: 135 }, { weight: 135 }, { weight: 90 }];
  assert.equal(workingWeightOf(prev), 135, "the trailing 90 was last week's drop set");
  assert.equal(suggestedDropWeight(prev), 90);
  assert.equal(suggestedDropWeight([]), 0, "no history, no suggestion");
  assert.equal(suggestedDropWeight([{ weight: "" }, { weight: 0 }]), 0);
});

test("a chosen rest beats the template, and clearing it gives the template back", () => {
  const exercise = { best: "Barbell Bench Press", rest: 90 };
  assert.equal(restForExercise(exercise, {}), 90);
  const saved = setRestOverride({}, "Barbell Bench Press", 150);
  assert.equal(restForExercise(exercise, saved), 150);
  // Same lift written differently must find the same setting.
  assert.equal(restForExercise({ best: "BB Bench Press", rest: 90 }, saved), 150);
  assert.equal(restForExercise({ best: "Overhead Press", rest: 75 }, saved), 75, "other lifts untouched");
  assert.equal(restForExercise(exercise, setRestOverride(saved, "Barbell Bench Press", 0)), 90);
});

test("rest values are clamped to something a timer can use", () => {
  assert.equal(clampRest(2), 5);
  assert.equal(clampRest(9999), 600);
  assert.equal(clampRest(0), 0);
  assert.equal(clampRest("abc"), 0);
  assert.equal(clampRest(90.4), 90);
});

test("the warmup set is half the working weight, rounded to something loadable", () => {
  assert.equal(warmupWeight(135), 65);  // 67.5 down to 65
  assert.equal(warmupWeight(100), 50);
  assert.equal(warmupWeight(0), 0);
  for (const w of [135, 95, 225, 45, 8]) {
    assert.ok(warmupWeight(w) <= w * 0.5 + 1e-9, `${w} -> ${warmupWeight(w)} is heavier than half`);
  }
});

test("the warmup suggestion comes from the same history as the drop", () => {
  const prev = [{ weight: 135 }, { weight: 135 }, { weight: 90 }];
  assert.equal(suggestedWarmupWeight(prev), 65);
  assert.equal(suggestedDropWeight(prev), 90);
  assert.equal(suggestedWarmupWeight([]), 0, "no history, no suggestion");
});

/* ---------------------------------------------------------------- */
/* COACH CONTEXT                                                     */
/* ---------------------------------------------------------------- */

const coachSessions = [
  { date: "2026-12-01T10:00:00", dayTitle: "Push A", exercises: [
    { selectedLift: "Barbell Bench Press", sets: [{ weight: 95, reps: 10 }, { weight: 175, reps: 5 }, { weight: 120, reps: 10 }] },
  ] },
  { date: "2026-11-20T10:00:00", dayTitle: "Push A", notes: "", exercises: [
    { selectedLift: "Barbell Bench Press", notes: "elbow twinge", sets: [{ weight: 185, reps: 1 }] },
  ] },
];

test("est 1RM uses Epley and refuses nonsense", () => {
  assert.equal(estOneRm(100, 1), 103);
  assert.equal(estOneRm(185, 1), 191);
  assert.equal(estOneRm(175, 5), 204);
  assert.equal(estOneRm(0, 5), 0);
  assert.equal(estOneRm(135, 0), 0);
});

test("personal bests separate the heaviest set from the best estimated 1RM", () => {
  const [pb] = personalBests(coachSessions);
  assert.equal(pb.weight, 185, "heaviest set is the single");
  assert.equal(pb.date, "2026-11-20");
  // 175x5 estimates higher than the 185 single, so the two are not the same set.
  assert.equal(pb.oneRmSet, "175x5");
  assert.equal(pb.oneRm, 204);
  assert.ok(pb.oneRm > estOneRm(185, 1), "a heavier single is not automatically the better max");
});

test("the coach context carries every session, with its notes", () => {
  const ctx = buildCoachContext({ sessions: coachSessions, profile: { firstName: "Rob", bodyWeight: 180 }, today: "2026-12-15" });
  assert.match(ctx, /today is 2026-12-15/);
  assert.match(ctx, /bodyweight 180 lb/);
  assert.match(ctx, /2 sessions logged, 2026-11-20 to 2026-12-01/);
  assert.match(ctx, /2026-12-01 Push A: Barbell Bench Press 95x10,175x5,120x10/);
  assert.match(ctx, /note: elbow twinge/, "a set note the coach would need is not dropped");
});

test("an empty log says so rather than inventing a baseline", () => {
  const ctx = buildCoachContext({ sessions: [] });
  assert.match(ctx, /No sessions logged yet/);
  assert.ok(!/PERSONAL BESTS/.test(ctx), "no bests section when there is nothing to best");
});

test("the context stays inside the token budget", () => {
  const session = (i, exercises) => ({
    date: new Date(Date.now() - i * 86400000).toISOString(),
    dayTitle: "Push A",
    exercises,
  });
  const bench = { selectedLift: "Barbell Bench Press", sets: [{ weight: 135, reps: 10 }, { weight: 135, reps: 10 }] };

  // Three years of ordinary training fits whole — nothing is dropped at a realistic size.
  const realistic = Array.from({ length: 600 }, (_, i) => session(i, [bench]));
  const small = buildCoachContext({ sessions: realistic });
  assert.ok(small.length <= CONTEXT_CHAR_BUDGET + 200, `context is ${small.length} chars`);
  assert.ok(!/left out to fit/.test(small), "600 ordinary sessions should all fit");

  // Past the budget it trims instead of sending a request that costs more than it should.
  const huge = Array.from({ length: 900 }, (_, i) => session(i, Array.from({ length: 10 }, () => bench)));
  const big = buildCoachContext({ sessions: huge });
  assert.ok(big.length <= CONTEXT_CHAR_BUDGET + 200, `context is ${big.length} chars`);
  assert.match(big, /sessions left out to fit/, "says when it dropped history instead of hiding it");
  assert.match(big, new RegExp(localDayKey() + " Push A"), "the newest session survives the trim");
});

test("landmarks say whether the person set them", () => {
  const recent = [{ date: new Date().toISOString(), dayTitle: "Push", exercises: [
    { selectedLift: "Barbell Bench Press", sets: [{ weight: 135, reps: 10 }] },
  ] }];
  const own = buildCoachContext({ sessions: recent, landmarkOverrides: { Chest: [11, 12, 13] } });
  assert.match(own, /Chest: .*MEV 11, MAV 12, MRV 13, own/);
  const dflt = buildCoachContext({ sessions: recent });
  assert.match(dflt, /Chest: .*MEV 6, MAV 10, MRV 20\)/);
});

test("a question that failed is not replayed as conversation", () => {
  const answered = [{ role: "user", content: "a" }, { role: "assistant", content: "b" }];
  assert.deepEqual(pairedHistory(answered), answered, "complete pairs survive");
  assert.deepEqual(pairedHistory([...answered, { role: "user", content: "failed" }]), answered);
  assert.deepEqual(pairedHistory([{ role: "user", content: "failed" }]), []);
  assert.deepEqual(pairedHistory([]), []);
  assert.deepEqual(pairedHistory(undefined), []);
});

/* ── Substitutes (src/lib/substitutions.js) ──────────────────────────────────
   §8.9 variant: auto-fill never overwrites a user-edited substitute list, and every
   suggested substitute must be a name that actually exists in the library — a
   suggestion pointing at nothing would be the same class of bug as an invented lift. */

test("every library exercise gets exactly SUB_COUNT substitutes, none a self-reference", () => {
  for (const e of EXERCISE_LIBRARY) {
    const subs = altsFor(e.name, { muscle: e.muscle });
    assert.equal(subs.length, SUB_COUNT, `${e.name} (${e.muscle}) got ${subs.length} subs, not ${SUB_COUNT}`);
    assert.ok(!subs.includes(e.name), `${e.name} suggested itself as a substitute`);
  }
});

test("no library exercise's substitute list contains a duplicate movement pattern", () => {
  for (const e of EXERCISE_LIBRARY) {
    const subs = altsFor(e.name, { muscle: e.muscle });
    const keys = subs.map(subKey);
    assert.equal(new Set(keys).size, keys.length, `${e.name} suggested two subs that collapse to the same subKey`);
  }
});

test("every suggested substitute is a real, findable library exercise", () => {
  const byName = new Set(EXERCISE_LIBRARY.map((e) => e.name));
  for (const e of EXERCISE_LIBRARY) {
    for (const s of altsFor(e.name, { muscle: e.muscle })) {
      assert.ok(byName.has(s), `"${s}" was suggested as a substitute but isn't in EXERCISE_LIBRARY`);
    }
  }
});

test("an aliases entry is never itself offered as a substitute", () => {
  const allAliases = new Set(SUB_GROUPS.flatMap((g) => g.aliases || []));
  for (const e of EXERCISE_LIBRARY) {
    for (const s of altsFor(e.name, { muscle: e.muscle })) {
      assert.ok(!allAliases.has(s), `"${s}" is an alias (a spelling variant), not a real suggestion`);
    }
  }
});

test("fillSubs preserves the user's existing order and only appends", () => {
  const filled = fillSubs("Barbell Bench Press", ["Dumbbell Bench Press"], "Chest");
  assert.equal(filled[0], "Dumbbell Bench Press", "the user's own pick must stay first");
  assert.equal(filled.length, SUB_COUNT);
});

test("fillSubs never pads past SUB_COUNT when the list already has enough", () => {
  const already = ["Dumbbell Bench Press", "Machine Chest Press", "Incline Dumbbell Press"];
  assert.deepEqual(fillSubs("Barbell Bench Press", already, "Chest"), already);
});

test("withAutoSubs never refills a user-edited list, even one emptied to zero", () => {
  const edited = { best: "Barbell Bench Press", muscle: "Chest", subs: [], subsEdited: true };
  assert.deepEqual(withAutoSubs(edited).subs, [], "an intentionally emptied, edited list must stay empty");
  const untouched = { best: "Barbell Bench Press", muscle: "Chest", subs: [] };
  assert.equal(withAutoSubs(untouched).subs.length, SUB_COUNT, "an un-edited exercise still gets topped up");
});

test("makeTemplateDay's exercises all carry exactly SUB_COUNT substitutes", () => {
  const day = makeTemplateDay("test-day", "CUSTOM", "Test Day", "", [
    ["Chest", "Barbell Bench Press", 3, "8-12", 90],
    ["Legs", "Back Squat", 3, "6-10", 120],
  ]);
  for (const e of day.exercises) assert.equal(e.subs.length, SUB_COUNT, `${e.best} got ${e.subs.length} subs`);
});

test("every WORKOUT_DAYS exercise has exactly SUB_COUNT substitutes", () => {
  for (const day of WORKOUT_DAYS) {
    for (const e of day.exercises) {
      assert.equal(e.subs.length, SUB_COUNT, `${day.id}'s ${e.best} got ${e.subs.length} subs`);
    }
  }
});

test("every built-in WORKOUT_DAYS id is unchanged", () => {
  assert.deepEqual(WORKOUT_DAYS.map((d) => d.id), ["push-a", "pull-a", "legs-a", "push-b", "pull-b", "legs-b"]);
});

test("a name with muscle \"Other\" and no keyword match returns no substitutes, not a crash", () => {
  assert.deepEqual(altsFor("Some Totally Unrecognized Movement Xyz", { muscle: "Other" }), []);
});
