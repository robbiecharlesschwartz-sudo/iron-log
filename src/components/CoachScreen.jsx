import { useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Clock, MessageSquare, Send, Sparkles, User } from "lucide-react";
import { InsightCard } from "./atoms";
import { C } from "../lib/constants";
import { estDurationMin } from "../lib/insights";
import { dayAccentColor } from "../lib/sessionUtils";
import { askCoach, pairedHistory } from "../lib/coachAsk";

const STARTERS = [
  "Which lift has stalled the longest?",
  "Am I training legs enough?",
  "What should I add weight to next?",
  "How has my bench moved in the last 3 months?",
];

/* Ask the coach anything about the log.
   The question and the whole training log go to /api/coach, which holds the API
   key; the browser never sees it. Answers are not saved — this is a scratchpad,
   and keeping a transcript would be a second store to sync and back up. */
function AskCoach({ sessions, profile, landmarkOverrides }) {
  const [turns, setTurns] = useState([]); // {role, content}
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  async function send(text) {
    const question = (text ?? q).trim();
    if (!question || busy) return;
    setQ(""); setError(null); setBusy(true);
    const history = pairedHistory(turns);
    setTurns([...history, { role: "user", content: question }]);
    try {
      const answer = await askCoach({ question, sessions, profile, landmarkOverrides, history });
      setTurns((t) => [...t, { role: "assistant", content: answer }]);
    } catch (err) {
      setError(String((err && err.message) || err));
    } finally {
      setBusy(false);
      requestAnimationFrame(() => endRef.current && endRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    }
  }

  return (
    <div className="rounded-2xl p-4 mb-4" style={{ backgroundColor: C.bg, border: `1px solid ${C.border}` }}>
      <div className="flex items-center gap-2 mb-1">
        <MessageSquare size={15} style={{ color: C.accent }} />
        <span className="text-[13px] font-bold tracking-tight" style={{ color: C.ink }}>Ask your coach</span>
      </div>
      <div className="text-[11.5px] mb-3" style={{ color: C.ink4 }}>It reads your whole log — every session, set and note.</div>

      {turns.length === 0 && !busy && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {STARTERS.map((s) => (
            <button key={s} onClick={() => send(s)} className="text-[11.5px] px-2.5 py-1.5 rounded-full text-left" style={{ backgroundColor: C.surface, color: C.ink2 }}>{s}</button>
          ))}
        </div>
      )}

      {turns.length > 0 && (
        <div className="flex flex-col gap-2 mb-3">
          {turns.map((t, i) => (
            <div key={i} className="rounded-xl px-3 py-2.5 text-[13px] whitespace-pre-wrap"
              style={t.role === "user"
                ? { backgroundColor: C.ink, color: "#fff", alignSelf: "flex-end", maxWidth: "85%" }
                : { backgroundColor: C.surface, color: C.ink, maxWidth: "95%" }}>
              {t.content}
            </div>
          ))}
          <div ref={endRef} />
        </div>
      )}

      {busy && <div className="text-[12px] mb-2" style={{ color: C.ink3 }}>Reading your log…</div>}
      {error && (
        <div className="rounded-xl px-3 py-2.5 text-[12px] mb-2" style={{ backgroundColor: C.badSoft, color: C.bad }}>{error}</div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your training…" disabled={busy}
          className="flex-1 rounded-xl px-3 py-2.5 text-[13px] outline-none" style={{ backgroundColor: C.surface, color: C.ink, border: `1px solid ${C.border}` }} />
        <button type="submit" disabled={busy || !q.trim()} className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: busy || !q.trim() ? C.border : C.ink }} aria-label="Send question">
          <Send size={15} color="#fff" />
        </button>
      </form>
    </div>
  );
}

export function CoachScreen({ insights, queued = 0, onDismissInsight, nextDay, onBack, onStartNext, profileName, sessions = [], profile = {}, landmarkOverrides = {} }) {
  const accent = nextDay ? dayAccentColor(nextDay) : C.accent;
  return (
    <div className="px-5 pt-5 pb-32">
      <div className="flex items-center gap-2 mb-5">
        <button onClick={onBack} className="p-2 -ml-2 rounded-lg" aria-label="Back"><ArrowLeft size={20} style={{ color: C.ink2 }} /></button>
        <div className="flex items-center gap-2"><div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ backgroundColor: C.accentSoft }}><Sparkles size={16} style={{ color: C.accent }} /></div><h1 className="text-[20px] font-bold tracking-tight" style={{ color: C.ink }}>Coach</h1></div>
      </div>

      {profileName && profileName !== "User" && (
        <div className="text-[14px] mb-4" style={{ color: C.ink2 }}>Here's what stands out, <span className="font-semibold" style={{ color: C.ink }}>{profileName}</span>.</div>
      )}

      {nextDay && (
        <div className="rounded-2xl p-4 mb-4" style={{ backgroundColor: C.ink }}>
          <div className="text-[11px] uppercase tracking-[0.12em] font-bold mb-1" style={{ color: "rgba(255,255,255,0.55)" }}>Recommended next</div>
          <div className="text-[20px] font-bold tracking-tight mb-1" style={{ color: "#fff" }}>{nextDay.title}</div>
          <div className="text-[12.5px] mb-3" style={{ color: "rgba(255,255,255,0.7)" }}>{nextDay.subtitle} · ~{estDurationMin(nextDay)} min</div>
          <button onClick={() => onStartNext(nextDay)} className="rounded-xl px-4 py-2.5 text-[13px] font-semibold flex items-center gap-1.5" style={{ backgroundColor: "#fff", color: C.ink }}>Start now <ArrowUpRight size={15} /></button>
        </div>
      )}

      <AskCoach sessions={sessions} profile={profile} landmarkOverrides={landmarkOverrides} />

      {insights.length === 0 ? (
        <div className="rounded-2xl p-6 text-center" style={{ backgroundColor: C.surface }}>
          <div className="text-[13px] font-semibold mb-1" style={{ color: C.ink2 }}>That's today's lot</div>
          <div className="text-[12px]" style={{ color: C.ink3 }}>
            {queued > 0
              ? `You've cleared the board. ${queued} more observation${queued === 1 ? "" : "s"} waiting — ${queued === 1 ? "it arrives" : "they arrive"} tomorrow.`
              : "You've cleared everything your coach had to say. New observations show up as you keep logging."}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">{insights.map((ins) => <InsightCard key={ins.id} insight={ins} onDismiss={onDismissInsight ? () => onDismissInsight(ins) : undefined} />)}</div>
      )}

      {/* The queue is deliberately drip-fed rather than dumped, so say so — otherwise a
          dismissed tip looks like it took its replacement with it. */}
      {insights.length > 0 && queued > 0 && (
        <div className="rounded-2xl p-3.5 mt-2.5 flex items-center gap-2.5" style={{ backgroundColor: C.surface }}>
          <Clock size={15} style={{ color: C.ink3 }} />
          <div className="text-[12.5px]" style={{ color: C.ink3 }}>
            {queued} more {queued === 1 ? "observation" : "observations"} queued. Your coach adds to this a few at a time, not all at once.
          </div>
        </div>
      )}

      <div className="rounded-2xl p-4 mt-4 text-center" style={{ backgroundColor: C.surface }}>
        <div className="text-[12.5px]" style={{ color: C.ink3 }}>Your coach surfaces these observations automatically from everything you log.</div>
      </div>
    </div>
  );
}

/* ====================================================================== */
/* NAV                                                                    */
/* ====================================================================== */

