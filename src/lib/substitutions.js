/* ======================================================================== */
/* Exercise substitution groups                                             */
/*                                                                          */
/* Every exercise belongs to exactly ONE group: a set of lifts that train   */
/* the same muscle with the same movement pattern, so any member can stand  */
/* in for any other without changing what the day is for.                   */
/*                                                                          */
/* Order inside a group is preference order: the closest, most commonly     */
/* available substitutes come first. altsFor() walks it top-down, so the    */
/* first three members that aren't the lift itself are what the user sees.  */
/*                                                                          */
/* `aliases` are other spellings of members (legacy template names, names the user  */
/* has logged). They resolve to the group but are never offered as a substitute.  */
/*                                                                          */
/* `fallback` names the nearest neighbouring group, used only to top a      */
/* small group up to three alternatives. It must be the same muscle.        */
/*                                                                          */
/* OVERRIDES pin a better first three for lifts whose best swaps aren't     */
/* simply "the top of their group" (e.g. Low-to-High Cable Fly should offer */
/* upper-chest flys before flat ones).                                      */
/* ======================================================================== */

export const SUB_COUNT = 3;

export const SUB_GROUPS = [
  /* ── Chest ─────────────────────────────────────────────────────────── */
  { id: "chest-flat-press", muscle: "Chest", label: "Flat chest press", fallback: "chest-incline-press", members: [
    "Barbell Bench Press", "Dumbbell Bench Press", "Machine Chest Press", "Smith Machine Bench Press",
    "Cable Press", "Floor Press", "Larsen Press", "Spoto Press", "Board Press", "Guillotine Press",
    "Push-Ups", "Push-Ups (weighted)", "Deficit Push-Up",
  ] },
  { id: "chest-incline-press", muscle: "Chest", label: "Incline chest press", fallback: "chest-flat-press", members: [
    "Incline Dumbbell Press", "Incline Machine Press", "Incline Barbell Press", "Smith Incline Press",
  ] },
  { id: "chest-decline-press", muscle: "Chest", label: "Decline press / dips", fallback: "chest-flat-press", members: [
    "Dips", "Weighted Dip", "Decline Barbell Press", "Decline Dumbbell Press",
  ] },
  { id: "chest-fly", muscle: "Chest", label: "Chest fly", fallback: null, members: [
    "Cable Fly", "Pec Deck", "Dumbbell Fly", "Cable Crossover", "Low-to-High Cable Fly", "Incline Cable Fly",
    "Single-Arm Cable Fly", "Cable Fly Partial Reps", "Machine Fly Partials", "Svend Press",
  ] },

  /* ── Back ──────────────────────────────────────────────────────────── */
  { id: "back-vertical-pull", muscle: "Back", label: "Vertical pull", fallback: "back-lat-isolation", members: [
    "Lat Pulldown", "Pull-Ups", "Weighted Pull-Ups", "Wide-Grip Lat Pulldown",
    "Neutral-Grip Pull-Up", "Chin-Up", "Assisted Pull-Ups", "Reverse-Grip Lat Pulldown", "Wide-Grip Pull-Up",
    "Front Pulldown", "Single-Arm Lat Pulldown",
  ], aliases: ["Lat Pulldown (wide grip)", "Weighted Pull-Up", "Pull-Up"] },
  { id: "back-row", muscle: "Back", label: "Horizontal row", fallback: null, members: [
    "Seated Cable Row", "Chest-Supported Row", "T-Bar Row", "Machine Row", "Barbell Row", "Dumbbell Row",
    "Single-Arm Dumbbell Row", "Pendlay Row", "Seal Row", "Meadows Row", "Kroc Row", "Wide-Grip Cable Row",
    "High Row", "Inverted Row",
  ] },
  { id: "back-lat-isolation", muscle: "Back", label: "Lat isolation", fallback: "back-vertical-pull", members: [
    "Straight-Arm Pulldown", "Machine Pullover", "Dumbbell Pullover",
  ] },
  { id: "back-rear-delt", muscle: "Back", label: "Rear delts", fallback: null, members: [
    "Face Pulls", "Reverse Pec Deck", "Rear Delt Cable Fly", "Bent-Over Reverse Fly", "Cable Rear Delt Fly",
  ], aliases: ["Rear Delt Fly", "Face Pull"] },
  { id: "back-deadlift", muscle: "Back", label: "Deadlift", fallback: "legs-hinge", members: [
    "Deadlift", "Trap Bar Deadlift", "Sumo Deadlift", "Rack Pull", "Snatch-Grip Deadlift",
  ] },
  { id: "back-traps", muscle: "Back", label: "Traps", fallback: null, members: [
    "Barbell Shrug", "Dumbbell Shrug", "Upright Row", "Kettlebell Upright Row", "Cable Shrug",
  ] },

  /* ── Shoulders ─────────────────────────────────────────────────────── */
  { id: "shoulders-press", muscle: "Shoulders", label: "Overhead press", fallback: null, members: [
    "Seated Dumbbell Shoulder Press", "Machine Shoulder Press", "Barbell Overhead Press", "Arnold Press", "Standing Overhead Press", "Landmine Press", "Push Press", "Z Press",
    "Behind-the-Neck Press",
  ], aliases: ["Overhead Press", "Seated Dumbbell Press"] },
  { id: "shoulders-lateral", muscle: "Shoulders", label: "Lateral raise", fallback: "back-traps", members: [
    "Dumbbell Lateral Raise", "Cable Lateral Raise", "Machine Lateral Raise", "Leaning Cable Lateral Raise",
  ] },
  { id: "shoulders-front", muscle: "Shoulders", label: "Front raise", fallback: "shoulders-press", members: [
    "Front Raise", "Plate Front Raise", "Cable Front Raise",
  ] },
  { id: "shoulders-rotator", muscle: "Shoulders", label: "Rotator cuff", fallback: "back-rear-delt", members: [
    "Shoulder External Rotation", "Cuban Press", "Side-Lying External Rotation",
  ] },

  /* ── Triceps ───────────────────────────────────────────────────────── */
  { id: "triceps-overhead", muscle: "Triceps", label: "Overhead / lengthened triceps", fallback: "triceps-pushdown", members: [
    "Overhead Cable Extension", "Dumbbell Overhead Extension", "Skull Crushers", "Cross-Body Extension",
    "Tate Press",
  ], aliases: ["Overhead Tricep Extension", "Skull Crusher"] },
  { id: "triceps-pushdown", muscle: "Triceps", label: "Pushdown", fallback: "triceps-overhead", members: [
    "Rope Pushdown", "Straight Bar Pushdown", "V-Bar Pushdown", "Single-Arm Pushdown", "Reverse-Grip Pushdown",
    "Dumbbell Kickback",
  ], aliases: ["Tricep Pushdown"] },
  { id: "triceps-compound", muscle: "Triceps", label: "Compound triceps", fallback: "triceps-overhead", members: [
    "Close-Grip Bench Press", "JM Press", "Diamond Push-Up", "Bench Dip",
  ] },

  /* ── Biceps ────────────────────────────────────────────────────────── */
  { id: "biceps-curl", muscle: "Biceps", label: "Biceps curl", fallback: "biceps-preacher", members: [
    "Barbell Curl", "EZ-Bar Curl", "Cable Curl", "Incline Dumbbell Curl", "Bayesian Curl", "Drag Curl",
    "Dumbbell Curl",
  ] },
  { id: "biceps-preacher", muscle: "Biceps", label: "Preacher / arms-in-front curl", fallback: "biceps-curl", members: [
    "Preacher Curl", "Machine Preacher Curl", "Spider Curl", "Concentration Curl",
  ], aliases: ["Preacher Curl - Alternating"] },
  { id: "biceps-hammer", muscle: "Biceps", label: "Hammer / brachialis", fallback: "biceps-curl", members: [
    "Hammer Curl", "Rope Hammer Curl", "Cross-Body DB Curl", "Reverse Curl", "Zottman Curl",
  ] },

  /* ── Legs: quads ───────────────────────────────────────────────────── */
  { id: "legs-squat", muscle: "Legs", label: "Squat / leg press", fallback: null, members: [
    "Back Squat", "Hack Squat", "Leg Press", "Front Squat", "Smith Machine Squat", "Belt Squat",
    "Safety Bar Squat", "Pause Squat", "Box Squat", "Goblet Squat", "Leg Press (high foot placement)",
  ], aliases: ["Barbell Squat"] },
  { id: "legs-quad-iso", muscle: "Legs", label: "Quad isolation", fallback: "legs-squat", members: [
    "Leg Extension", "Sissy Squat", "Reverse Nordic", "Spanish Squat",
  ] },
  { id: "legs-lunge", muscle: "Legs", label: "Single-leg / lunge", fallback: "legs-squat", members: [
    "Bulgarian Split Squat", "Walking Lunges", "Split Squat", "Reverse Lunge", "Step-Ups", "Curtsy Lunge",
  ], aliases: ["Walking Lunge", "Step-Up"] },

  /* ── Legs: hamstrings / glutes ─────────────────────────────────────── */
  { id: "legs-hinge", muscle: "Legs", label: "Hip hinge", fallback: "back-deadlift", members: [
    "Romanian Deadlift", "Dumbbell RDL", "Stiff-Leg Deadlift", "Good Morning", "Single-Leg RDL",
    "Cable Pull-Through",
  ] },
  { id: "legs-curl", muscle: "Legs", label: "Leg curl", fallback: null, members: [
    "Seated Leg Curl", "Lying Leg Curl", "Standing Leg Curl", "Nordic Curl", "Glute-Ham Raise",
  ], aliases: ["Leg Curl"] },
  { id: "legs-glute", muscle: "Legs", label: "Hip thrust / glutes", fallback: "legs-hinge", members: [
    "Hip Thrust", "Machine Hip Thrust", "Glute Bridge", "Single-Leg Hip Thrust", "Cable Kickback", "Frog Pump",
  ], aliases: ["Barbell Hip Thrust"] },
  { id: "legs-abduction", muscle: "Legs", label: "Hip abduction", fallback: null, members: [
    "Hip Abduction Machine", "Cable Hip Abduction", "Banded Lateral Walk", "Side-Lying Hip Abduction",
  ], aliases: ["Hip Abduction"] },
  { id: "legs-adduction", muscle: "Legs", label: "Hip adduction", fallback: null, members: [
    "Hip Adduction Machine", "Cable Hip Adduction", "Copenhagen Plank", "Sumo Goblet Squat",
  ], aliases: ["Hip Adduction"] },
  { id: "legs-calves", muscle: "Legs", label: "Calves", fallback: null, members: [
    "Standing Calf Raise", "Seated Calf Raise", "Leg Press Calf Raise", "Smith Machine Calf Raise",
    "Donkey Calf Raise", "Single-Leg Calf Raise",
  ], aliases: ["Calf Raise"] },

  /* ── Core ──────────────────────────────────────────────────────────── */
  { id: "core-crunch", muscle: "Core", label: "Weighted crunch", fallback: "core-leg-raise", members: [
    "Cable Crunch", "Weighted Crunch", "MTS Abdominal Crunch", "Decline Sit-Up", "Bicycle Crunch",
  ] },
  { id: "core-leg-raise", muscle: "Core", label: "Leg raise", fallback: "core-crunch", members: [
    "Hanging Leg Raise", "Hanging Knee Raise", "Captain's Chair Leg Raise", "Toes-to-Bar", "L-Sit",
  ] },
  { id: "core-anti-extension", muscle: "Core", label: "Plank / anti-extension", fallback: "core-crunch", members: [
    "Weighted Plank", "Plank", "Ab Wheel Rollout", "Dead Bug",
  ], aliases: ["Ab Wheel"] },
  { id: "core-anti-rotation", muscle: "Core", label: "Anti-rotation / obliques", fallback: null, members: [
    "Pallof Press", "Side Plank", "Woodchopper", "Russian Twist", "Suitcase Carry",
  ] },
  { id: "core-carry", muscle: "Core", label: "Loaded carry", fallback: "core-anti-rotation", members: [
    "Farmer's Carry", "Trap Bar Carry",
  ] },

  /* ── Cardio ────────────────────────────────────────────────────────── */
  { id: "cardio-run", muscle: "Cardio", label: "Running", fallback: "cardio-walk", members: [
    "Treadmill Run", "Outdoor Run", "Elliptical",
  ] },
  { id: "cardio-walk", muscle: "Cardio", label: "Walking / climbing", fallback: "cardio-run", members: [
    "Incline Treadmill Walk", "Treadmill Walk", "Incline Walk", "Stair Climber", "Hiking",
  ] },
  { id: "cardio-cycle", muscle: "Cardio", label: "Cycling", fallback: null, members: [
    "Stationary Bike", "Spin Bike", "Assault Bike", "Outdoor Cycling",
  ] },
  { id: "cardio-row", muscle: "Cardio", label: "Rowing / full-body erg", fallback: null, members: [
    "Rowing Machine", "Ski Erg", "Swimming", "Battle Ropes",
  ] },
  { id: "cardio-conditioning", muscle: "Cardio", label: "Conditioning", fallback: null, members: [
    "Jump Rope", "Burpees", "Box Jumps", "Mountain Climbers", "Sled Push", "Sled Pull", "High Knees",
    "Jumping Jacks",
  ] },
];

/* Hand-picked first choices where "top of the group" isn't the best swap. Anything
   listed here goes first; altsFor() then tops up from the group as usual. */
export const OVERRIDES = {
  "Barbell Bench Press": ["Dumbbell Bench Press", "Machine Chest Press", "Smith Machine Bench Press"],
  "Push-Ups": ["Deficit Push-Up", "Dumbbell Bench Press", "Machine Chest Press"],
  "Low-to-High Cable Fly": ["Incline Cable Fly", "Cable Fly", "Pec Deck"],
  "Incline Cable Fly": ["Low-to-High Cable Fly", "Cable Fly", "Pec Deck"],
  "Cable Fly Partial Reps": ["Machine Fly Partials", "Cable Fly", "Pec Deck"],
  "Weighted Pull-Ups": ["Pull-Ups", "Lat Pulldown", "Neutral-Grip Pull-Up"],
  "Pull-Ups": ["Lat Pulldown", "Assisted Pull-Ups", "Neutral-Grip Pull-Up"],
  "Chin-Up": ["Reverse-Grip Lat Pulldown", "Pull-Ups", "Neutral-Grip Pull-Up"],
  "Single-Arm Lat Pulldown": ["Lat Pulldown", "Straight-Arm Pulldown", "Machine Pullover"],
  "T-Bar Row": ["Chest-Supported Row", "Barbell Row", "Seated Cable Row"],
  "Dumbbell Row": ["Single-Arm Dumbbell Row", "Chest-Supported Row", "Seated Cable Row"],
  "Single-Arm Dumbbell Row": ["Dumbbell Row", "Kroc Row", "Chest-Supported Row"],
  "Upright Row": ["Kettlebell Upright Row", "Cable Lateral Raise", "Dumbbell Shrug"],
  "Kettlebell Upright Row": ["Upright Row", "Cable Lateral Raise", "Dumbbell Lateral Raise"],
  "Leg Press": ["Hack Squat", "Belt Squat", "Smith Machine Squat"],
  "Hack Squat": ["Leg Press", "Belt Squat", "Smith Machine Squat"],
  "Leg Press (high foot placement)": ["Leg Press", "Hack Squat", "Belt Squat"],
  "Lat Pulldown (wide grip)": ["Wide-Grip Pull-Up", "Lat Pulldown", "Single-Arm Lat Pulldown"],
  "Hanging Leg Raise": ["Hanging Knee Raise", "Captain's Chair Leg Raise", "Toes-to-Bar"],
  "Romanian Deadlift": ["Dumbbell RDL", "Stiff-Leg Deadlift", "Seated Leg Curl"],
  "Incline Dumbbell Curl": ["Bayesian Curl", "Cable Curl", "Drag Curl"],
  "Drag Curl": ["EZ-Bar Curl", "Barbell Curl", "Incline Dumbbell Curl"],
  "Straight Bar Pushdown": ["Rope Pushdown", "V-Bar Pushdown", "Reverse-Grip Pushdown"],
  "Hip Thrust": ["Machine Hip Thrust", "Glute Bridge", "Single-Leg Hip Thrust"],
};

/* ── Name matching ────────────────────────────────────────────────────── */

// Spelling variants of ONE exercise. Used to stop "Face Pull" being offered as a
// substitute for "Face Pulls". Never map two different exercises together here.
const SPELLINGS = {
  "face pull": "face pulls",
  "weighted pull up": "weighted pull ups", "weighted pullup": "weighted pull ups",
  "pull up": "pull ups", "pullup": "pull ups", "pullups": "pull ups",
  "skull crusher": "skull crushers",
  "walking lunge": "walking lunges",
  "step up": "step ups",
  "barbell squat": "back squat", "barbell back squat": "back squat",
  "barbell hip thrust": "hip thrust",
  "overhead press": "barbell overhead press", "ohp": "barbell overhead press",
  "seated dumbbell press": "seated dumbbell shoulder press",
  "ab wheel": "ab wheel rollout",
  "wide grip lat pulldown": "lat pulldown wide grip",
  "hip abduction": "hip abduction machine",
  "hip adduction": "hip adduction machine",
};

export function subKey(name) {
  const k = String(name || "").toLowerCase().replace(/[()\-–_,.']/g, " ").replace(/\s+/g, " ").trim();
  return SPELLINGS[k] || k;
}

const GROUP_BY_ID = Object.fromEntries(SUB_GROUPS.map((g) => [g.id, g]));
const GROUP_OF = (() => {
  const m = new Map();
  for (const g of SUB_GROUPS) for (const n of [...g.members, ...(g.aliases || [])]) if (!m.has(subKey(n))) m.set(subKey(n), g.id);
  return m;
})();

/* Keyword rules for names that aren't in any group — exercises the user typed
   themselves. Same discipline as muscleForLift: specific first, generic last, and
   the first match wins. */
const KEYWORD_RULES = [
  [["leg press calf", "calf"], "legs-calves"],
  [["abduct"], "legs-abduction"],
  [["adduct"], "legs-adduction"],
  [["leg curl", "hamstring curl", "nordic", "glute ham", "glute-ham"], "legs-curl"],
  [["rdl", "romanian", "stiff leg", "stiff-leg", "good morning", "pull through", "pull-through"], "legs-hinge"],
  [["hip thrust", "glute bridge", "kickback", "frog pump", "glute"], "legs-glute"],
  [["leg extension", "sissy", "reverse nordic", "spanish squat"], "legs-quad-iso"],
  [["lunge", "split squat", "step up", "step-up", "bulgarian"], "legs-lunge"],
  [["squat", "leg press"], "legs-squat"],
  [["face pull", "reverse pec", "rear delt", "reverse fly"], "back-rear-delt"],
  [["external rotation", "internal rotation", "rotator", "cuban"], "shoulders-rotator"],
  [["lateral raise", "side raise", "y raise"], "shoulders-lateral"],
  [["front raise"], "shoulders-front"],
  [["shrug", "upright row"], "back-traps"],
  [["shoulder press", "overhead press", "military press", "arnold", "push press", "ohp"], "shoulders-press"],
  [["overhead extension", "overhead tricep", "skull", "french press", "cross body ext", "tate"], "triceps-overhead"],
  [["pushdown", "push down", "kickback"], "triceps-pushdown"],
  [["close grip", "close-grip", "jm press", "diamond", "bench dip"], "triceps-compound"],
  [["hammer", "reverse curl", "zottman", "brachialis"], "biceps-hammer"],
  [["preacher", "spider", "concentration", "scott curl"], "biceps-preacher"],
  [["curl"], "biceps-curl"],
  [["deadlift", "rack pull"], "back-deadlift"],
  [["pullover", "straight arm", "straight-arm"], "back-lat-isolation"],
  [["pulldown", "pull down", "pull up", "pull-up", "pullup", "chin up", "chin-up"], "back-vertical-pull"],
  [["row"], "back-row"],
  [["fly", "flye", "crossover", "pec deck", "svend"], "chest-fly"],
  [["incline"], "chest-incline-press"],
  [["decline", "dip"], "chest-decline-press"],
  [["bench", "chest press", "push up", "push-up", "pushup", "floor press"], "chest-flat-press"],
  [["leg raise", "knee raise", "toes to bar", "l sit", "l-sit"], "core-leg-raise"],
  [["crunch", "sit up", "sit-up", "situp"], "core-crunch"],
  [["plank", "ab wheel", "rollout", "dead bug"], "core-anti-extension"],
  [["pallof", "woodchop", "russian twist", "oblique"], "core-anti-rotation"],
  [["carry", "farmer"], "core-carry"],
  [["treadmill run", "run", "jog"], "cardio-run"],
  [["walk", "hike", "stair"], "cardio-walk"],
  [["bike", "cycl", "spin"], "cardio-cycle"],
  [["row erg", "rowing", "ski erg", "swim"], "cardio-row"],
  [["jump", "burpee", "sled", "climber", "battle rope", "jacks"], "cardio-conditioning"],
];

// Last resort for a custom lift no keyword caught: the main group for its muscle.
const DEFAULT_GROUP_FOR_MUSCLE = {
  Chest: "chest-flat-press", Back: "back-row", Shoulders: "shoulders-press", Triceps: "triceps-pushdown",
  Biceps: "biceps-curl", Legs: "legs-squat", Core: "core-crunch", Cardio: "cardio-walk",
};

/** Group id for any exercise name, library or custom. `muscle` is the exercise's
    stored muscle/section, used only when nothing else matches. Returns null for
    names we genuinely can't place (e.g. muscle "Other") — those get no auto subs. */
export function groupIdFor(name, muscle) {
  const k = subKey(name);
  if (GROUP_OF.has(k)) return GROUP_OF.get(k);
  for (const [words, id] of KEYWORD_RULES) if (words.some((w) => k.includes(w))) return id;
  return DEFAULT_GROUP_FOR_MUSCLE[muscle] || null;
}

export function groupFor(name, muscle) {
  const id = groupIdFor(name, muscle);
  return id ? GROUP_BY_ID[id] : null;
}

/** The suggested substitutes for a lift: OVERRIDES first, then its group in order,
    then the fallback group. Never includes the lift itself, never repeats a lift
    under a different spelling, and skips anything in `exclude`. */
export function altsFor(name, { muscle, count = SUB_COUNT, exclude = [] } = {}) {
  const self = subKey(name);
  const seen = new Set([self, ...exclude.map(subKey)]);
  const out = [];
  const take = (list) => {
    for (const n of list || []) {
      if (out.length >= count) return;
      const k = subKey(n);
      if (seen.has(k)) continue;
      seen.add(k); out.push(n);
    }
  };
  const canonical = SUB_GROUPS.flatMap((g) => [...g.members, ...(g.aliases || [])]).find((n) => subKey(n) === self);
  take(OVERRIDES[name] || OVERRIDES[canonical]);
  const g = groupFor(name, muscle);
  if (g) {
    take(g.members);
    if (g.fallback) take(GROUP_BY_ID[g.fallback].members);
  }
  return out;
}

/** Bring an exercise's subs up to `count` without disturbing anything the user
    already has: existing subs keep their order and stay first. Used to backfill
    old data and the built-in PPL days (which ship with two). */
export function fillSubs(best, subs, muscle, count = SUB_COUNT) {
  const kept = [];
  const seen = new Set([subKey(best)]);
  for (const s of subs || []) { const k = subKey(s); if (!seen.has(k)) { seen.add(k); kept.push(s); } }
  if (kept.length >= count) return kept;
  return [...kept, ...altsFor(best, { muscle, count: count - kept.length, exclude: kept })];
}

/** Every name that can be offered as a substitute. Each must exist in the library. */
export const ALL_GROUPED_NAMES = SUB_GROUPS.flatMap((g) => g.members);

/* Real exercises the groups offer that the library didn't have yet. Spread these into
   EXERCISE_LIBRARY_RAW so every suggested substitute is also findable in the picker,
   gets a muscle from muscleForLift, and has a default rest. Same shape as lx(). */
const add = (name, muscle, equipment, rest) => ({ name, muscle, equipment, rest });
export const LIBRARY_ADDITIONS = [
  add("Push-Ups (weighted)", "Chest", "Bodyweight", 75),
  add("Smith Incline Press", "Chest", "Machine", 120),
  add("Dumbbell Fly", "Chest", "Dumbbell", 75),
  add("Cable Fly Partial Reps", "Chest", "Cable", 60),
  add("Machine Fly Partials", "Chest", "Machine", 60),
  add("Assisted Pull-Ups", "Back", "Machine", 90),
  add("Front Pulldown", "Back", "Cable", 90),
  add("High Row", "Back", "Machine", 90),
  add("Kettlebell Upright Row", "Shoulders", "Kettlebell", 60),
  add("Cable Shrug", "Back", "Cable", 60),
  add("Cable Front Raise", "Shoulders", "Cable", 60),
  add("Side-Lying External Rotation", "Shoulders", "Dumbbell", 45),
  add("V-Bar Pushdown", "Triceps", "Cable", 60),
  add("Dumbbell Curl", "Biceps", "Dumbbell", 60),
  add("Cross-Body DB Curl", "Biceps", "Dumbbell", 60),
  add("Leg Press (high foot placement)", "Legs", "Machine", 120),
  add("Spanish Squat", "Legs", "Bodyweight", 75),
  add("Cable Hip Abduction", "Legs", "Cable", 60),
  add("Banded Lateral Walk", "Legs", "Bodyweight", 45),
  add("Side-Lying Hip Abduction", "Legs", "Bodyweight", 45),
  add("Cable Hip Adduction", "Legs", "Cable", 60),
  add("Copenhagen Plank", "Legs", "Bodyweight", 45),
  add("Sumo Goblet Squat", "Legs", "Dumbbell", 90),
  add("MTS Abdominal Crunch", "Core", "Machine", 60),
  add("Captain's Chair Leg Raise", "Core", "Bodyweight", 60),
  add("Trap Bar Carry", "Core", "Barbell", 90),
];

/** The single place every creation path runs an exercise through before it's stored.
    Leaves a user-edited list alone (even if the user emptied it on purpose); otherwise
    tops the exercise's subs up to SUB_COUNT from its own group. */
export function withAutoSubs(exercise) {
  if (exercise.subsEdited === true) return exercise;
  const best = exercise.best;
  const muscle = exercise.muscle || exercise.section;
  return { ...exercise, subs: fillSubs(best, exercise.subs, muscle) };
}
