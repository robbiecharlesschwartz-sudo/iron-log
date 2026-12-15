import { buildCoachContext } from "./coachContext";

export const COACH_ENDPOINT = "/api/coach";

/* A question that failed leaves its user turn in the thread with nothing under it.
   Send only answered pairs, so a failed attempt is not replayed as conversation. */
export function pairedHistory(turns) {
  const out = [...(turns || [])];
  while (out.length && out[out.length - 1].role !== "assistant") out.pop();
  return out;
}

/* Ask the coach a question about the log.
 * The answer comes from /api/coach, which holds the API key; nothing here has it.
 */
export async function askCoach({ question, sessions, profile, landmarkOverrides, history = [], endpoint = COACH_ENDPOINT, fetchImpl = fetch }) {
  const context = buildCoachContext({ sessions, profile, landmarkOverrides });
  const res = await fetchImpl(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, context, history }),
  });
  // A host without the function doesn't 404 — its SPA fallback serves index.html with a
  // 200, so the status alone would say "fine". The content type is what gives it away.
  const isJson = (res.headers.get("content-type") || "").includes("application/json");
  if (!isJson) {
    throw new Error("No coach is running on this address — only the deployment that holds the API key has it. Open the app on its Vercel URL.");
  }
  let data = null;
  try { data = await res.json(); } catch { /* truncated or malformed body */ }
  if (!res.ok) throw new Error((data && data.error) || `The coach could not be reached (${res.status}).`);
  if (!data || typeof data.answer !== "string") throw new Error("The coach sent back something unreadable.");
  return data.answer;
}
