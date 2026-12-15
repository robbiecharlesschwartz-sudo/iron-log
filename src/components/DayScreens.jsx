import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, ArrowUpRight, ChevronDown, ChevronUp, Dumbbell, Link2, Play, Plus, Search, Star, Trash2, X } from "lucide-react";
import { CatTag, EquipPill, FavoriteStar } from "./atoms";
import { ACCENT, C } from "../lib/constants";
import { EQUIPMENT_FILTERS, MUSCLE_ORDER, autoMuscleForDay, ex, mergeLibrary } from "../lib/exerciseLibrary";
import { estDurationMin } from "../lib/insights";
import { dayAccentColor, relativeDays } from "../lib/sessionUtils";
import { muscleForLift } from "../lib/muscleMapping";
import { makeId } from "../lib/id";
import { favoriteSet, favoritesFirst } from "../lib/favorites";
import { withAutoSubs } from "../lib/substitutions";

// Compact substitute chip editor used wherever a day's exercise list is itself being
// edited (Day Preview's editMode). Mirrors ExerciseCard's edit UI in WorkoutScreen.jsx,
// but saves straight through commitDayExercises instead of the live session.
function DaySubsEditor({ exercise, customExercises, onUpdate, onReset }) {
  const [addingSub, setAddingSub] = useState(false);
  const [subQuery, setSubQuery] = useState("");
  const subs = exercise.subs || [];
  const subChoices = useMemo(() => {
    const chosen = new Set([exercise.best, ...subs].map((n) => n.toLowerCase()));
    // exercise.muscle/section may be a display slot label ("Primary Chest Press") rather
    // than a real muscle group on a built-in day — muscleForLift resolves the real one.
    const musc = muscleForLift(exercise.best) || exercise.muscle || exercise.section;
    const pool = mergeLibrary(customExercises || []).filter((ex2) => ex2.muscle === musc && !chosen.has(ex2.name.toLowerCase()));
    const q = subQuery.trim().toLowerCase();
    return (q ? pool.filter((ex2) => ex2.name.toLowerCase().includes(q)) : pool).slice(0, 20);
  }, [exercise.best, subs, exercise.muscle, exercise.section, customExercises, subQuery]);

  return (
    <div className="mt-1.5">
      <div className="flex gap-1.5 mb-1.5 flex-wrap items-center">
        {subs.map((s) => (
          <span key={s} className="text-[11.5px] pl-2 pr-1 py-0.5 rounded-full font-medium flex items-center gap-1" style={{ backgroundColor: C.surface, color: C.ink2 }}>
            {s}
            <button onClick={() => onUpdate(subs.filter((x) => x !== s))} aria-label={`Remove ${s}`} className="flex items-center"><X size={11} style={{ color: C.ink3 }} /></button>
          </span>
        ))}
        {subs.length < 3 && (
          <button onClick={() => { setAddingSub((v) => !v); setSubQuery(""); }} className="text-[11.5px] px-2 py-0.5 rounded-full font-medium" style={{ backgroundColor: C.accentSoft, color: C.accent }}>+ Add</button>
        )}
        <button onClick={onReset} className="text-[11.5px] font-semibold" style={{ color: C.ink3 }}>Reset</button>
      </div>
      {addingSub && (
        <div className="rounded-xl p-2 mb-1.5" style={{ backgroundColor: C.surface, border: `1px solid ${C.border}` }}>
          <input value={subQuery} onChange={(e) => setSubQuery(e.target.value)} placeholder="Search exercises" autoFocus
            className="w-full rounded-lg px-2.5 py-1.5 text-[13px] outline-none mb-2" style={{ backgroundColor: C.bg, color: C.ink, border: `1px solid ${C.border2}` }} />
          <div className="max-h-36 overflow-y-auto flex flex-col gap-0.5">
            {subChoices.map((c) => (
              <button key={c.name} onClick={() => { onUpdate([...subs, c.name]); setAddingSub(false); setSubQuery(""); }} className="text-left rounded-lg px-2.5 py-1.5 text-[13px]" style={{ color: C.ink }}>{c.name}</button>
            ))}
            {subChoices.length === 0 && <div className="text-[12px] py-1.5 text-center" style={{ color: C.ink3 }}>No matches.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export function DayPreviewScreen({ day, sessions, activeSession, onStart, onResume, onBack, onAddExercise, onRemoveAdded, onDeleteCustomDay, onReorderExercise, onRemoveExercise, onUpdateExerciseSubs, onResetExerciseSubs, customExercises }) {
  const accent = dayAccentColor(day);
  const lastDone = sessions.find((s) => s.dayId === day.id);
  // A session already running for THIS day turns the primary action into "resume" —
  // starting again would rebuild it from the template and discard the logged sets.
  const liveHere = !!activeSession && activeSession.dayId === day.id;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editMode, setEditMode] = useState(false);

  return (
    <div className="px-5 pt-5 pb-32">
      <div className="flex items-center gap-2 mb-5">
        <button onClick={onBack} className="p-2 -ml-2 rounded-lg" aria-label="Back"><ArrowLeft size={20} style={{ color: C.ink2 }} /></button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight truncate" style={{ color: C.ink }}>{day.title}</h1>
            <CatTag tag={day.tag} colorOverride={accent} />
          </div>
          <div className="text-[12.5px] mt-0.5" style={{ color: C.ink2 }}>{day.subtitle}</div>
        </div>
      </div>

      <div className="text-[12px] mb-4" style={{ color: C.ink3 }}>
        {day.exercises.length} exercises · ~{estDurationMin(day)} min{lastDone ? ` · last done ${relativeDays(lastDone.date)}` : ""}
      </div>

      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[11px] uppercase tracking-[0.14em] font-bold" style={{ color: C.ink3 }}>Exercises</span>
        <div className="flex items-center gap-3">
          <button onClick={() => setEditMode(v => !v)} className="flex items-center gap-1 text-[12px] font-semibold" style={{ color: editMode ? C.accent : C.ink3 }}>
            {editMode ? "Done" : "Edit"}
          </button>
          <button onClick={() => onAddExercise(day)} className="flex items-center gap-1 text-[12px] font-semibold" style={{ color: C.accent }}><Plus size={14} /> Add</button>
        </div>
      </div>

      <div className="flex flex-col mb-6">
        {day.exercises.map((e, idx) => {
          const linkedFromPrev = idx > 0 && !!day.exercises[idx - 1]?.linkedToNext;
          const inGroup = e.linkedToNext || linkedFromPrev;
          return (
          <div key={e.id} className="p-3.5 flex items-start gap-2" style={{
            backgroundColor: C.bg,
            border: `1px solid ${C.border}`,
            marginBottom: e.linkedToNext ? 2 : 8,
            borderTopLeftRadius: linkedFromPrev ? 6 : 16, borderTopRightRadius: linkedFromPrev ? 6 : 16,
            borderBottomLeftRadius: e.linkedToNext ? 6 : 16, borderBottomRightRadius: e.linkedToNext ? 6 : 16,
          }}>
            {editMode && (
              <div className="flex flex-col gap-1 shrink-0 mr-1">
                <button onClick={() => onReorderExercise(day.id, e.id, -1)} disabled={idx === 0} className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: C.surface, opacity: idx === 0 ? 0.35 : 1 }} aria-label="Move up"><ChevronUp size={14} style={{ color: C.ink2 }} /></button>
                <button onClick={() => onReorderExercise(day.id, e.id, 1)} disabled={idx === day.exercises.length - 1} className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: C.surface, opacity: idx === day.exercises.length - 1 ? 0.35 : 1 }} aria-label="Move down"><ChevronDown size={14} style={{ color: C.ink2 }} /></button>
              </div>
            )}
            <div className="flex-1 min-w-0">
              {inGroup && (
                <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-wide font-bold px-1.5 py-[1px] rounded-full mb-1" style={{ color: C.accent, backgroundColor: C.surface }}>
                  <Link2 size={9} /> Superset
                </span>
              )}
              {e.section && <div className="text-[10px] uppercase tracking-wide font-semibold mb-0.5" style={{ color: C.ink3 }}>{e.section}</div>}
              <div className="text-[14px] font-semibold" style={{ color: C.ink }}>{e.best}</div>
              {editMode ? (
                <DaySubsEditor exercise={e} customExercises={customExercises}
                  onUpdate={(subs) => onUpdateExerciseSubs(day.id, e.id, subs)}
                  onReset={() => onResetExerciseSubs(day.id, e.id)} />
              ) : (
                e.subs.length > 0 && <div className="text-[12px] mt-0.5" style={{ color: C.ink3 }}>or {e.subs.join(" / ")}</div>
              )}
              <div className="text-[12px] tabular-nums mt-1" style={{ color: C.ink2 }}>{e.setsLabel} × {e.repsLabel} · rest {e.rest}s</div>
            </div>
            {editMode
              ? <button onClick={() => onRemoveExercise(day.id, e.id, e.added)} className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: C.badSoft }} aria-label="Delete exercise"><Trash2 size={14} style={{ color: C.bad }} /></button>
              : (e.added && <button onClick={() => onRemoveAdded(day.id, e.id)} className="p-1.5 shrink-0" aria-label="Remove"><X size={15} style={{ color: C.ink3 }} /></button>)}
          </div>
          );
        })}
      </div>

      {liveHere ? (
        <button onClick={onResume} className="w-full rounded-2xl py-4 text-[15px] font-semibold mb-3 flex items-center justify-center gap-2" style={{ backgroundColor: C.good, color: "#fff" }}>
          <Play size={16} fill="#fff" /> Resume workout
        </button>
      ) : (
        <button onClick={() => onStart(day)} className="w-full rounded-2xl py-4 text-[15px] font-semibold mb-3 flex items-center justify-center gap-2" style={{ backgroundColor: C.ink, color: "#fff" }}>
          Start workout <ArrowUpRight size={17} />
        </button>
      )}

      {/* Adding an exercise stays inline (there's an "Add" at the top of the list) and
          the floating bar goes to starting, which otherwise sits below every exercise on
          a long day. It's gone the moment a workout is actually running — at that point
          the thing to do is resume, and a stray tap here would have rebuilt the session
          from the template and thrown away everything already logged. */}
      {!activeSession && (
        <button onClick={() => onStart(day)} aria-label="Start workout"
          className="fixed left-5 right-5 z-30 flex items-center justify-center gap-2 rounded-2xl py-3.5"
          style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)", backgroundColor: C.ink, color: "#fff", boxShadow: "0 10px 28px rgba(0,0,0,0.3)" }}>
          <Play size={17} fill="#fff" />
          <span className="text-[14px] font-semibold">Start workout</span>
        </button>
      )}

      {day.custom && (confirmDelete ? (
        <div className="flex items-center justify-center gap-3 text-[12px]">
          <span style={{ color: C.ink2 }}>Delete this day?</span>
          <button onClick={() => onDeleteCustomDay(day.id)} className="font-semibold px-3 py-1.5 rounded-lg" style={{ backgroundColor: C.bad, color: "#fff" }}>Delete</button>
          <button onClick={() => setConfirmDelete(false)} style={{ color: C.ink3 }}>Cancel</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDelete(true)} className="w-full text-center text-[12px] font-semibold" style={{ color: C.ink3 }}>Delete custom day</button>
      ))}
    </div>
  );
}

/* ====================================================================== */
/* ADD EXERCISE — searchable library                                     */
/* ====================================================================== */

// Two labelled slots showing what's picked so far, sticky under the header so the
// pair stays visible while scrolling the library. Nothing is added until Confirm —
// either slot can be re-picked first.
function SupersetSlots({ slots, activeSlot, onSelectSlot, onClearSlot, onConfirm }) {
  const ready = slots[0] && slots[1];
  return (
    <div className="sticky z-10 pt-1 pb-2.5 mb-1" style={{ top: "env(safe-area-inset-top, 0px)", backgroundColor: C.bg }}>
      <div className="rounded-2xl p-3" style={{ backgroundColor: C.accentSoft }}>
        <div className="flex items-center gap-1.5 mb-2">
          <Link2 size={13} style={{ color: C.accent }} />
          <span className="text-[11px] uppercase tracking-wide font-bold" style={{ color: C.accent }}>Build a superset</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {[0, 1].map((i) => {
            const picked = slots[i];
            const isActive = activeSlot === i && !picked;
            return (
              <button key={i} onClick={() => (picked ? onClearSlot(i) : onSelectSlot(i))}
                className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left"
                style={{ backgroundColor: C.bg, border: `1.5px ${picked ? "solid" : "dashed"} ${isActive ? C.accent : C.border2}` }}>
                <span className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold"
                  style={{ backgroundColor: picked ? C.accent : "transparent", color: picked ? "#fff" : C.ink3, border: picked ? "none" : `1.5px solid ${C.border2}` }}>
                  {i + 1}
                </span>
                <span className="flex-1 min-w-0 truncate text-[13px] font-semibold" style={{ color: picked ? C.ink : C.ink3 }}>
                  {picked ? picked.name : (isActive ? "Pick an exercise below…" : "Tap to fill this slot")}
                </span>
                {picked && <X size={14} style={{ color: C.ink3 }} />}
              </button>
            );
          })}
        </div>
        <button onClick={onConfirm} disabled={!ready} className="w-full mt-2.5 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5"
          style={{ backgroundColor: ready ? C.accent : C.border, color: ready ? "#fff" : C.ink3 }}>
          <Link2 size={14} /> {ready ? "Confirm superset" : "Pick 2 exercises"}
        </button>
      </div>
    </div>
  );
}


export function AddExerciseScreen({ day, onAdd, onBack, customExercises, favorites, onToggleFavorite }) {
  const accent = dayAccentColor(day);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("All");
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customKind, setCustomKind] = useState("lifting");
  const [customMuscle, setCustomMuscle] = useState(null); // null = use the auto-suggested muscle
  const [mode, setMode] = useState("single"); // "single" | "superset"
  const [slots, setSlots] = useState([null, null]); // the two exercises being paired
  const [activeSlot, setActiveSlot] = useState(0); // which slot the next pick fills
  const autoMuscle = autoMuscleForDay(day, customKind);
  const effectiveMuscle = customMuscle || autoMuscle;
  const fullLibrary = useMemo(() => mergeLibrary(customExercises), [customExercises]);
  const favSet = useMemo(() => favoriteSet(favorites), [favorites]);

  // The app is one long scrolling page, so arriving here from a workout kept whatever
  // scroll position the workout had — which dropped you into the middle of the library.
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = fullLibrary.filter((e) => {
      if (filter !== "All" && e.equipment !== filter) return false;
      if (!needle) return true;
      return e.name.toLowerCase().includes(needle) || e.muscle.toLowerCase().includes(needle);
    });
    const byMuscle = {};
    for (const e of list) (byMuscle[e.muscle] = byMuscle[e.muscle] || []).push(e);
    return byMuscle;
  }, [q, filter, fullLibrary]);

  // Starred exercises are pinned above the muscle groups, but still obey the search and
  // the equipment filter — a pinned section that ignored the filter would contradict the
  // list underneath it.
  const favorited = useMemo(
    () => Object.values(results).flat().filter((e) => favSet.has(e.name.trim().toLowerCase())),
    [results, favSet],
  );

  function switchMode(m) { setMode(m); setSlots([null, null]); setActiveSlot(0); }
  function fillSlot(libEx) {
    const next = [...slots];
    next[activeSlot] = libEx;
    setSlots(next);
    const nextEmpty = next.findIndex((s) => !s);
    setActiveSlot(nextEmpty === -1 ? activeSlot : nextEmpty);
  }
  function clearSlot(i) { setSlots((s) => { const next = [...s]; next[i] = null; return next; }); setActiveSlot(i); }
  function confirmSuperset() { if (slots[0] && slots[1]) onAdd(day.id, slots[0], slots[1]); }
  function handlePick(libEx) {
    if (mode === "superset") { fillSlot(libEx); return; }
    onAdd(day.id, libEx);
  }
  function addCustom() {
    if (!customName.trim()) return;
    const built = { name: customName.trim(), muscle: effectiveMuscle, equipment: customKind === "cardio" ? "Cardio" : "Other", rest: 90, kind: customKind, isCustom: true };
    setCustomName(""); setShowCustom(false); setCustomKind("lifting"); setCustomMuscle(null);
    handlePick(built);
  }

  function row(e) {
    return (
      <div key={e.name} className="rounded-2xl flex items-center pr-1.5" style={{ backgroundColor: C.bg, border: `1px solid ${C.border}` }}>
        <button onClick={() => handlePick(e)} className="flex-1 min-w-0 p-3.5 flex items-center gap-3 text-left active:scale-[0.99] transition-transform">
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold truncate" style={{ color: C.ink }}>{e.name}</div>
            <div className="mt-1"><EquipPill equipment={e.equipment} /></div>
          </div>
          <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: C.accentSoft }}>
            {mode === "superset" ? <Link2 size={15} style={{ color: C.accent }} /> : <Plus size={16} style={{ color: C.accent }} />}
          </div>
        </button>
        {onToggleFavorite && <FavoriteStar on={favSet.has(e.name.trim().toLowerCase())} onToggle={() => onToggleFavorite(e.name)} name={e.name} />}
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 pb-32">
      <div className="flex items-center gap-2 mb-4">
        <button onClick={onBack} className="p-2 -ml-2 rounded-lg" aria-label="Back"><ArrowLeft size={20} style={{ color: C.ink2 }} /></button>
        <h1 className="text-[18px] font-bold tracking-tight" style={{ color: C.ink }}>Add to {day.title}</h1>
      </div>

      <div className="flex gap-1.5 p-1 rounded-xl mb-3" style={{ backgroundColor: C.surface }}>
        {[["single", "Single exercise"], ["superset", "Superset (2 exercises)"]].map(([k, lab]) => (
          <button key={k} onClick={() => switchMode(k)} className="flex-1 py-2 rounded-lg text-[12.5px] font-semibold" style={{ backgroundColor: mode === k ? C.bg : "transparent", color: mode === k ? C.ink : C.ink3 }}>{lab}</button>
        ))}
      </div>
      {mode === "superset" && (
        <SupersetSlots slots={slots} activeSlot={activeSlot} onSelectSlot={setActiveSlot} onClearSlot={clearSlot} onConfirm={confirmSuperset} />
      )}

      {/* Search stays put as the list scrolls — the library is hundreds of rows long, and
          scrolling back to the top to narrow it down was the whole friction. The negative
          margin lets its background span the full width while the page keeps its gutter. */}
      <div className="-mx-5 px-5 pt-1 pb-2" style={{ position: "sticky", top: "env(safe-area-inset-top, 0px)", zIndex: 20, backgroundColor: C.bg }}>
        <div className="flex items-center gap-2 rounded-2xl px-3.5 py-3" style={{ backgroundColor: C.surface }}>
          <Search size={17} style={{ color: C.ink3 }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercises or muscle" className="flex-1 bg-transparent outline-none text-[15px]" style={{ color: C.ink }} />
          {q && <button onClick={() => setQ("")} aria-label="Clear"><X size={16} style={{ color: C.ink3 }} /></button>}
        </div>
      </div>

      <div className="flex gap-1.5 mb-5 overflow-x-auto pb-1">
        {EQUIPMENT_FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className="text-[12px] px-3 py-1.5 rounded-full font-semibold whitespace-nowrap shrink-0"
            style={{ backgroundColor: filter === f ? C.ink : C.surface, color: filter === f ? "#fff" : C.ink2 }}>{f}</button>
        ))}
      </div>

      {favorited.length > 0 && (
        <div className="mb-5">
          <div className="text-[11px] uppercase tracking-[0.14em] font-bold mb-2 flex items-center gap-1.5" style={{ color: C.push }}>
            <Star size={12} fill={C.push} strokeWidth={2} /> Starred
          </div>
          <div className="flex flex-col gap-2">{favorited.map(row)}</div>
        </div>
      )}

      {Object.keys(results).length === 0 ? (
        <div className="text-center py-12 text-[14px]" style={{ color: C.ink3 }}>No matches. Try another search.</div>
      ) : MUSCLE_ORDER.filter((m) => results[m]).map((muscle) => (
        <div key={muscle} className="mb-5">
          <div className="text-[11px] uppercase tracking-[0.14em] font-bold mb-2" style={{ color: C.ink3 }}>{muscle}</div>
          <div className="flex flex-col gap-2">{favoritesFirst(results[muscle], favSet).map(row)}</div>
        </div>
      ))}

      {/* Custom exercise at bottom */}
      <div className="mt-2 rounded-2xl p-4" style={{ backgroundColor: C.surface, border: `1px solid ${C.border}` }}>
        <div className="text-[12px] font-semibold mb-1.5" style={{ color: C.ink }}>Create custom exercise</div>
        {showCustom ? (
          <div className="flex flex-col gap-2.5">
            <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Exercise name" className="w-full rounded-xl px-3 py-2 text-[14px] outline-none" style={{ backgroundColor: C.bg, color: C.ink, border: `1px solid ${C.border2}` }} autoFocus onKeyDown={(e) => e.key === "Enter" && addCustom()} />
            <div className="flex gap-2">
              <button onClick={() => setCustomKind("lifting")} className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5" style={{ backgroundColor: customKind === "lifting" ? C.ink : C.bg, color: customKind === "lifting" ? "#fff" : C.ink2, border: `1px solid ${customKind === "lifting" ? C.ink : C.border2}` }}>
                <Dumbbell size={14} /> Weight lifting
              </button>
              <button onClick={() => setCustomKind("cardio")} className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5" style={{ backgroundColor: customKind === "cardio" ? C.ink : C.bg, color: customKind === "cardio" ? "#fff" : C.ink2, border: `1px solid ${customKind === "cardio" ? C.ink : C.border2}` }}>
                <Activity size={14} /> Cardio
              </button>
            </div>
            <div className="text-[11px]" style={{ color: C.ink4 }}>{customKind === "cardio" ? "Cardio is timed during the workout — no sets or reps." : "Weight lifting logs sets, reps, and weight."}</div>
            <div className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: C.ink3 }}>Muscle group</div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {MUSCLE_ORDER.map((m) => (
                <button key={m} onClick={() => setCustomMuscle(m)} className="text-[12px] px-3 py-1.5 rounded-full font-semibold whitespace-nowrap shrink-0"
                  style={{ backgroundColor: effectiveMuscle === m ? C.ink : C.bg, color: effectiveMuscle === m ? "#fff" : C.ink2, border: `1px solid ${effectiveMuscle === m ? C.ink : C.border2}` }}>{m}</button>
              ))}
            </div>
            <button onClick={addCustom} disabled={!customName.trim()} className="w-full py-2.5 rounded-xl text-[13px] font-semibold" style={{ backgroundColor: customName.trim() ? C.ink : C.border, color: customName.trim() ? "#fff" : C.ink3 }}>Add exercise</button>
          </div>
        ) : (
          <button onClick={() => setShowCustom(true)} className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: C.accent }}>
            <Plus size={15} /> Add custom exercise name
          </button>
        )}
      </div>
    </div>
  );
}

/* ====================================================================== */
/* SET ROW + EXERCISE CARD                                                */
/* ====================================================================== */


export function blankRow(o) { return { tempId: makeId(), name: "", section: "", setsCount: "3", repsLabel: "8-12", rest: "90", ...o }; }

function SideDayDetail({ day, onBack, onStart, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const accent = ACCENT[day.tag] || C.accent;
  return (
    <div>
      <div className="flex items-center gap-2 mb-5">
        <button onClick={onBack} className="p-2 -ml-2 rounded-lg" aria-label="Back"><ArrowLeft size={20} style={{ color: C.ink2 }} /></button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] font-bold tracking-tight truncate" style={{ color: C.ink }}>{day.title}</h1>
            <CatTag tag={day.tag} colorOverride={accent} />
          </div>
          {day.subtitle && <div className="text-[12.5px] mt-0.5" style={{ color: C.ink2 }}>{day.subtitle}</div>}
        </div>
      </div>
      <div className="text-[12px] mb-4" style={{ color: C.ink3 }}>{day.exercises.length} exercises · ~{estDurationMin(day)} min</div>
      <div className="flex flex-col gap-2 mb-6">
        {day.exercises.map((e) => (
          <div key={e.id} className="rounded-2xl p-3.5" style={{ backgroundColor: C.bg, border: `1px solid ${C.border}` }}>
            {e.section && <div className="text-[10px] uppercase tracking-wide font-semibold mb-0.5" style={{ color: C.ink3 }}>{e.section}</div>}
            <div className="text-[14px] font-semibold" style={{ color: C.ink }}>{e.best}</div>
            {(e.subs || []).length > 0 && <div className="text-[12px] mt-0.5" style={{ color: C.ink3 }}>or {e.subs.join(" / ")}</div>}
            <div className="text-[12px] tabular-nums mt-1" style={{ color: C.ink2 }}>{e.setsLabel} × {e.repsLabel} · rest {e.rest}s</div>
          </div>
        ))}
      </div>
      <button onClick={() => onStart(day)} className="w-full rounded-2xl py-4 text-[15px] font-semibold mb-3 flex items-center justify-center gap-2" style={{ backgroundColor: C.ink, color: "#fff" }}>
        Start workout <ArrowUpRight size={17} />
      </button>
      {confirmDelete ? (
        <div className="flex items-center justify-center gap-3 text-[12px]">
          <span style={{ color: C.ink2 }}>Delete this side workout?</span>
          <button onClick={() => onDelete(day.id)} className="font-semibold px-3 py-1.5 rounded-lg" style={{ backgroundColor: C.bad, color: "#fff" }}>Delete</button>
          <button onClick={() => setConfirmDelete(false)} style={{ color: C.ink3 }}>Cancel</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDelete(true)} className="w-full text-center text-[12px] font-semibold" style={{ color: C.ink3 }}>Delete side workout</button>
      )}
    </div>
  );
}

function SideWorkoutsPanel({ sideDays, onStart, onDelete, onSwitchToBuild }) {
  const [viewing, setViewing] = useState(null);
  const day = viewing ? sideDays.find((d) => d.id === viewing) : null;

  if (day) {
    return <SideDayDetail day={day} onBack={() => setViewing(null)} onStart={onStart} onDelete={(id) => { onDelete(id); setViewing(null); }} />;
  }

  return (
    <div>
      <p className="text-[12.5px] mb-4" style={{ color: C.ink3 }}>Saved workouts that live outside your training plan — try something once without touching your rotation, or keep a stash of one-off days.</p>
      {sideDays.length === 0 ? (
        <div className="text-center py-10 text-[14px]" style={{ color: C.ink3 }}>No side workouts yet.</div>
      ) : (
        <div className="flex flex-col gap-2 mb-4">
          {sideDays.map((d) => {
            const accent = ACCENT[d.tag] || C.accent;
            return (
              <button key={d.id} onClick={() => setViewing(d.id)} className="rounded-2xl text-left p-4 flex items-center gap-3.5 w-full" style={{ backgroundColor: C.bg, border: `1px solid ${C.border}` }}>
                <div className="w-1 self-stretch rounded-full shrink-0" style={{ backgroundColor: accent }} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[15px] font-semibold tracking-tight" style={{ color: C.ink }}>{d.title}</span>
                    <CatTag tag={d.tag} colorOverride={accent} />
                  </div>
                  <div className="text-[12px]" style={{ color: C.ink3 }}>{d.exercises.length} exercises · ~{estDurationMin(d)} min</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      <button onClick={onSwitchToBuild} className="w-full rounded-2xl p-4 flex items-center justify-center gap-2 text-[13px] font-semibold" style={{ backgroundColor: C.surface, color: C.accent }}>
        <Plus size={15} /> Build a new side workout
      </button>
    </div>
  );
}

export function NewDayScreen({ onSave, onSaveSide, onCancel, customExercises, onNewCustomExercise, sideDays, onStartSideDay, onDeleteSideDay }) {
  const [screenTab, setScreenTab] = useState("build"); // "build" | "side"
  const [destination, setDestination] = useState("plan"); // "plan" | "side"
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [tag, setTag] = useState("CUSTOM");
  const [rows, setRows] = useState(() => [blankRow()]);
  const [pickingFor, setPickingFor] = useState(null); // tempId being picked
  const [pickerQ, setPickerQ] = useState("");
  const [pickerFilter, setPickerFilter] = useState("All");
  const [customInput, setCustomInput] = useState(""); // for custom exercise name
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customKind, setCustomKind] = useState("lifting");
  const [customMuscle, setCustomMuscle] = useState(null); // null = use the auto-suggested muscle
  const [ssSlots, setSsSlots] = useState([null, null]); // the two exercises being paired
  const [ssActive, setSsActive] = useState(0); // which slot the next pick fills
  const autoCustomMuscle = customKind === "cardio" ? "Cardio" : (tag === "PUSH" ? "Chest" : tag === "PULL" ? "Back" : tag === "LEGS" ? "Legs" : "Other");
  const effectiveCustomMuscle = customMuscle || autoCustomMuscle;

  const canSave = title.trim() && rows.some((r) => r.name.trim());
  const inputCls = "w-full rounded-xl px-3 py-2.5 text-[15px] outline-none";
  const inputSty = { backgroundColor: C.surface, color: C.ink };

  const fullLibrary = useMemo(() => mergeLibrary(customExercises), [customExercises]);
  const pickerResults = useMemo(() => {
    const needle = pickerQ.trim().toLowerCase();
    const list = fullLibrary.filter((e) => {
      if (pickerFilter !== "All" && e.equipment !== pickerFilter) return false;
      if (!needle) return true;
      return e.name.toLowerCase().includes(needle) || e.muscle.toLowerCase().includes(needle);
    });
    const byMuscle = {};
    for (const e of list) (byMuscle[e.muscle] = byMuscle[e.muscle] || []).push(e);
    return byMuscle;
  }, [pickerQ, pickerFilter, fullLibrary]);

  function closePicker() {
    setPickingFor(null); setPickerQ(""); setPickerFilter("All"); setShowCustomInput(false); setCustomInput("");
    setSsSlots([null, null]); setSsActive(0);
  }
  function startAddSuperset() {
    setSsSlots([null, null]); setSsActive(0);
    setPickingFor("__superset__");
  }
  function fillSsSlot(built) {
    const next = [...ssSlots];
    next[ssActive] = built;
    setSsSlots(next);
    const nextEmpty = next.findIndex((s) => !s);
    setSsActive(nextEmpty === -1 ? ssActive : nextEmpty);
    setPickerQ(""); setPickerFilter("All"); setShowCustomInput(false); setCustomInput("");
  }
  function clearSsSlot(i) { setSsSlots((s) => { const next = [...s]; next[i] = null; return next; }); setSsActive(i); }
  function confirmSs() {
    if (!ssSlots[0] || !ssSlots[1]) return;
    setRows((r) => [...r, blankRow({ ...ssSlots[0], linkedToNext: true }), blankRow(ssSlots[1])]);
    closePicker();
  }
  function removeRow(tempId) {
    setRows((r) => {
      const idx = r.findIndex((x) => x.tempId === tempId);
      if (idx === -1) return r;
      const next = r.filter((x) => x.tempId !== tempId);
      // If the row right before the one we're removing was linked to it, that link
      // now dangles (or would silently re-pair with whatever follows) — clear it.
      if (idx > 0 && r[idx - 1].linkedToNext) next[idx - 1] = { ...next[idx - 1], linkedToNext: false };
      return next;
    });
  }

  function pickExercise(libEx) {
    const cardio = libEx.muscle === "Cardio" || libEx.equipment === "Cardio";
    const built = { name: libEx.name, section: libEx.muscle, rest: String(libEx.rest || 90), kind: cardio ? "cardio" : "lifting" };
    if (pickingFor === "__superset__") { fillSsSlot(built); return; }
    setRows((r) => r.map((x) => x.tempId === pickingFor ? { ...x, ...built } : x));
    closePicker();
  }
  function pickCustom() {
    if (!customInput.trim()) return;
    const muscle = effectiveCustomMuscle;
    const built = { name: customInput.trim(), kind: customKind, section: muscle };
    onNewCustomExercise && onNewCustomExercise({ name: built.name, muscle, equipment: customKind === "cardio" ? "Cardio" : "Other", rest: 90, kind: customKind, isCustom: true });
    if (pickingFor === "__superset__") { fillSsSlot(built); setCustomKind("lifting"); setCustomMuscle(null); return; }
    setRows((r) => r.map((x) => x.tempId === pickingFor ? { ...x, name: customInput.trim(), kind: customKind, section: muscle } : x));
    closePicker(); setCustomKind("lifting"); setCustomMuscle(null);
  }

  function handleSave() {
    const exercises = rows.filter((r) => r.name.trim()).map((r, i) => {
      const cardio = r.kind === "cardio" || r.section === "Cardio";
      return withAutoSubs({ id: `custom-ex-${makeId()}-${i}`, section: r.section.trim(), best: r.name.trim(), subs: [], kind: cardio ? "cardio" : "lifting", muscle: r.section.trim(), setsLabel: cardio ? "—" : String(r.setsCount || "3"), repsLabel: cardio ? "timed" : (r.repsLabel.trim() || "8-12"), rest: Number(r.rest) || 90, prefill: cardio ? 0 : Math.max(1, Number(r.setsCount) || 3), linkedToNext: !!r.linkedToNext });
    });
    const day = { id: `custom-${makeId()}`, tag, title: title.trim(), subtitle: subtitle.trim() || `${exercises.length} exercises`, custom: true, exercises };
    if (destination === "side") onSaveSide(day); else onSave(day);
  }

  // Exercise picker overlay
  if (pickingFor !== null) {
    return (
      <div className="px-5 pt-5 pb-32">
        <div className="flex items-center gap-2 mb-4">
          <button onClick={closePicker} className="p-2 -ml-2 rounded-lg" aria-label="Back"><ArrowLeft size={20} style={{ color: C.ink2 }} /></button>
          <h1 className="text-[18px] font-bold tracking-tight" style={{ color: C.ink }}>
            {pickingFor === "__superset__" ? "New superset" : "Pick an exercise"}
          </h1>
        </div>
        {pickingFor === "__superset__" && (
          <SupersetSlots slots={ssSlots} activeSlot={ssActive} onSelectSlot={setSsActive} onClearSlot={clearSsSlot} onConfirm={confirmSs} />
        )}
        <div className="flex items-center gap-2 rounded-2xl px-3.5 py-3 mb-3" style={{ backgroundColor: C.surface }}>
          <Search size={17} style={{ color: C.ink3 }} />
          <input value={pickerQ} onChange={(e) => setPickerQ(e.target.value)} placeholder="Search exercises or muscle" className="flex-1 bg-transparent outline-none text-[15px]" style={{ color: C.ink }} autoFocus />
          {pickerQ && <button onClick={() => setPickerQ("")} aria-label="Clear"><X size={16} style={{ color: C.ink3 }} /></button>}
        </div>
        <div className="flex gap-1.5 mb-5 overflow-x-auto pb-1">
          {EQUIPMENT_FILTERS.map((f) => (
            <button key={f} onClick={() => setPickerFilter(f)} className="text-[12px] px-3 py-1.5 rounded-full font-semibold whitespace-nowrap shrink-0"
              style={{ backgroundColor: pickerFilter === f ? C.ink : C.surface, color: pickerFilter === f ? "#fff" : C.ink2 }}>{f}</button>
          ))}
        </div>
        {Object.keys(pickerResults).length === 0 ? (
          <div className="text-center py-8 text-[14px]" style={{ color: C.ink3 }}>No matches.</div>
        ) : MUSCLE_ORDER.filter((m) => pickerResults[m]).map((muscle) => (
          <div key={muscle} className="mb-5">
            <div className="text-[11px] uppercase tracking-[0.14em] font-bold mb-2" style={{ color: C.ink3 }}>{muscle}</div>
            <div className="flex flex-col gap-2">
              {pickerResults[muscle].map((e) => (
                <button key={e.name} onClick={() => pickExercise(e)} className="rounded-2xl p-3.5 flex items-center gap-3 text-left" style={{ backgroundColor: C.bg, border: `1px solid ${C.border}` }}>
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-semibold truncate" style={{ color: C.ink }}>{e.name}</div>
                    <div className="mt-1"><EquipPill equipment={e.equipment} /></div>
                  </div>
                  {pickingFor === "__superset__" ? <Link2 size={15} style={{ color: C.accent }} /> : <Plus size={16} style={{ color: C.accent }} />}
                </button>
              ))}
            </div>
          </div>
        ))}
        {/* Custom exercise at bottom */}
        <div className="mt-4 rounded-2xl p-4" style={{ backgroundColor: C.surface, border: `1px solid ${C.border}` }}>
          <div className="text-[12px] font-semibold mb-2" style={{ color: C.ink }}>Create custom exercise</div>
          {showCustomInput ? (
            <div className="flex flex-col gap-2.5">
              <input value={customInput} onChange={(e) => setCustomInput(e.target.value)} placeholder="Exercise name" className="w-full rounded-xl px-3 py-2 text-[14px] outline-none" style={{ backgroundColor: C.bg, color: C.ink, border: `1px solid ${C.border2}` }} autoFocus onKeyDown={(e) => e.key === "Enter" && pickCustom()} />
              <div className="flex gap-2">
                <button onClick={() => setCustomKind("lifting")} className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5" style={{ backgroundColor: customKind === "lifting" ? C.ink : C.bg, color: customKind === "lifting" ? "#fff" : C.ink2, border: `1px solid ${customKind === "lifting" ? C.ink : C.border2}` }}><Dumbbell size={14} /> Weight lifting</button>
                <button onClick={() => setCustomKind("cardio")} className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5" style={{ backgroundColor: customKind === "cardio" ? C.ink : C.bg, color: customKind === "cardio" ? "#fff" : C.ink2, border: `1px solid ${customKind === "cardio" ? C.ink : C.border2}` }}><Activity size={14} /> Cardio</button>
              </div>
              <div className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: C.ink3 }}>Muscle group</div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {MUSCLE_ORDER.map((m) => (
                  <button key={m} onClick={() => setCustomMuscle(m)} className="text-[12px] px-3 py-1.5 rounded-full font-semibold whitespace-nowrap shrink-0"
                    style={{ backgroundColor: effectiveCustomMuscle === m ? C.ink : C.bg, color: effectiveCustomMuscle === m ? "#fff" : C.ink2, border: `1px solid ${effectiveCustomMuscle === m ? C.ink : C.border2}` }}>{m}</button>
                ))}
              </div>
              <button onClick={pickCustom} disabled={!customInput.trim()} className="w-full py-2.5 rounded-xl text-[13px] font-semibold" style={{ backgroundColor: customInput.trim() ? C.ink : C.border, color: customInput.trim() ? "#fff" : C.ink3 }}>Add exercise</button>
            </div>
          ) : (
            <button onClick={() => setShowCustomInput(true)} className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: C.accent }}>
              <Plus size={15} /> Add custom exercise name
            </button>
          )}
        </div>
      </div>
    );
  }

  const tabSwitcher = (
    <div className="flex gap-1.5 p-1 rounded-xl mb-5" style={{ backgroundColor: C.surface }}>
      {[["build", "Build a day"], ["side", "Side workouts"]].map(([k, lab]) => (
        <button key={k} onClick={() => setScreenTab(k)} className="flex-1 py-2 rounded-lg text-[12.5px] font-semibold" style={{ backgroundColor: screenTab === k ? C.bg : "transparent", color: screenTab === k ? C.ink : C.ink3 }}>{lab}</button>
      ))}
    </div>
  );

  if (screenTab === "side") {
    return (
      <div className="px-5 pt-5 pb-32">
        <div className="flex items-center gap-2 mb-5">
          <button onClick={onCancel} className="p-2 -ml-2 rounded-lg" aria-label="Back"><ArrowLeft size={20} style={{ color: C.ink2 }} /></button>
          <h1 className="text-[18px] font-bold tracking-tight" style={{ color: C.ink }}>New workout day</h1>
        </div>
        {tabSwitcher}
        <SideWorkoutsPanel sideDays={sideDays} onStart={onStartSideDay} onDelete={onDeleteSideDay} onSwitchToBuild={() => { setDestination("side"); setScreenTab("build"); }} />
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 pb-32">
      <div className="flex items-center gap-2 mb-5">
        <button onClick={onCancel} className="p-2 -ml-2 rounded-lg" aria-label="Back"><ArrowLeft size={20} style={{ color: C.ink2 }} /></button>
        <h1 className="text-[18px] font-bold tracking-tight" style={{ color: C.ink }}>New workout day</h1>
      </div>
      {tabSwitcher}
      <label className="text-[11px] uppercase tracking-wide font-bold" style={{ color: C.ink3 }}>Day name</label>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Arms Day" className={inputCls + " mt-1 mb-3"} style={inputSty} />
      <label className="text-[11px] uppercase tracking-wide font-bold" style={{ color: C.ink3 }}>Subtitle (optional)</label>
      <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="e.g. Biceps & triceps focus" className={inputCls + " mt-1 mb-3"} style={inputSty} />
      <label className="text-[11px] uppercase tracking-wide font-bold" style={{ color: C.ink3 }}>Add to</label>
      <div className="flex gap-1.5 mt-1 mb-4">
        <button onClick={() => setDestination("plan")} className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold" style={{ backgroundColor: destination === "plan" ? C.ink : C.surface, color: destination === "plan" ? "#fff" : C.ink2 }}>My Plan</button>
        <button onClick={() => setDestination("side")} className="flex-1 py-2 rounded-xl text-[12.5px] font-semibold" style={{ backgroundColor: destination === "side" ? C.ink : C.surface, color: destination === "side" ? "#fff" : C.ink2 }}>Side Workout</button>
      </div>
      <div className="text-[11px] mb-4 -mt-2" style={{ color: C.ink4 }}>{destination === "side" ? "Saved outside your training plan — start it on demand, never in the rotation." : "Added to your Program list and joins the day rotation."}</div>
      <label className="text-[11px] uppercase tracking-wide font-bold" style={{ color: C.ink3 }}>Focus</label>
      <div className="flex gap-1.5 mt-1 mb-4 flex-wrap">
        {["PUSH", "PULL", "LEGS", "UPPER", "LOWER", "CUSTOM"].map((tg) => <button key={tg} onClick={() => setTag(tg)} className="text-[12px] px-3 py-1.5 rounded-full font-semibold" style={{ backgroundColor: tag === tg ? C.ink : C.surface, color: tag === tg ? "#fff" : C.ink2 }}>{tg.charAt(0) + tg.slice(1).toLowerCase()}</button>)}
      </div>
      <div className="text-[11px] uppercase tracking-wide font-bold mb-2" style={{ color: C.ink3 }}>Exercises</div>
      <div className="flex flex-col mb-3">
        {rows.map((row, idx) => {
          const linkedFromPrev = idx > 0 && !!rows[idx - 1].linkedToNext;
          const inGroup = row.linkedToNext || linkedFromPrev;
          return (
          <div key={row.tempId} className="p-3" style={{
            backgroundColor: C.bg,
            border: `1px solid ${C.border}`,
            marginBottom: row.linkedToNext ? 2 : 10,
            borderTopLeftRadius: linkedFromPrev ? 6 : 16, borderTopRightRadius: linkedFromPrev ? 6 : 16,
            borderBottomLeftRadius: row.linkedToNext ? 6 : 16, borderBottomRightRadius: row.linkedToNext ? 6 : 16,
          }}>
            {inGroup && (
              <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-wide font-bold px-1.5 py-[1px] rounded-full mb-1.5" style={{ color: C.accent, backgroundColor: C.surface }}>
                <Link2 size={9} /> Superset
              </span>
            )}
            <div className="flex gap-2 mb-2">
              <button onClick={() => setPickingFor(row.tempId)} className="flex-1 rounded-lg px-2.5 py-2 text-left text-[14px] outline-none" style={{ backgroundColor: C.surface, color: row.name ? C.ink : C.ink3 }}>
                {row.name || "Tap to pick exercise →"}
              </button>
              <button onClick={() => removeRow(row.tempId)} className="p-2 rounded-lg shrink-0" style={{ backgroundColor: C.surface }} aria-label="Remove"><X size={14} style={{ color: C.ink3 }} /></button>
            </div>
            {row.name && (
              <>
                <input value={row.section} onChange={(e) => setRows((r) => r.map((x) => x.tempId === row.tempId ? { ...x, section: e.target.value } : x))} placeholder="Muscle group (optional)" className="w-full rounded-lg px-2.5 py-2 text-[13px] outline-none mb-2" style={{ backgroundColor: C.surface, color: C.ink }} />
                {row.kind === "cardio" ? (
                  <div className="flex items-center gap-2 rounded-lg px-2.5 py-2" style={{ backgroundColor: C.surface }}>
                    <Activity size={13} style={{ color: C.accent }} />
                    <span className="text-[12px] font-semibold" style={{ color: C.accent }}>Cardio — timed only</span>
                  </div>
                ) : (
                <div className="flex gap-2">
                  {[["Sets", "setsCount", "number"], ["Reps", "repsLabel", "text"], ["Rest (s)", "rest", "number"]].map(([lab, key, ty]) => (
                    <div key={key} className="flex-1">
                      <span className="text-[9px] uppercase font-bold" style={{ color: C.ink3 }}>{lab}</span>
                      <input type={ty} value={row[key]} onChange={(e) => setRows((r) => r.map((x) => x.tempId === row.tempId ? { ...x, [key]: e.target.value } : x))} className="w-full rounded-lg px-2 py-1.5 text-[15px] tabular-nums outline-none mt-0.5" style={{ backgroundColor: C.surface, color: C.ink }} />
                    </div>
                  ))}
                </div>
                )}
              </>
            )}
          </div>
          );
        })}
      </div>
      <div className="flex gap-2 mb-6">
        <button onClick={() => setRows((r) => [...r, blankRow()])} className="flex-1 rounded-xl py-2.5 text-[12px] font-semibold flex items-center justify-center gap-1.5" style={{ backgroundColor: C.surface, color: C.ink2 }}><Plus size={14} /> Add exercise</button>
        <button onClick={startAddSuperset} className="flex-1 rounded-xl py-2.5 text-[12px] font-semibold flex items-center justify-center gap-1.5" style={{ backgroundColor: C.surface, color: C.ink2 }}><Link2 size={14} /> Add superset</button>
      </div>
      <button onClick={handleSave} disabled={!canSave} className="w-full rounded-2xl py-3.5 text-[15px] font-semibold" style={{ backgroundColor: canSave ? C.ink : C.surface, color: canSave ? "#fff" : C.ink3 }}>{destination === "side" ? "Save side workout" : "Save workout day"}</button>
    </div>
  );
}

/* ====================================================================== */
/* PROGRESS — grouped by muscle, with time range + strength-to-weight     */
/* ====================================================================== */

