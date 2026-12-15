import { GoogleGenAI } from "@google/genai";

/* The coach's question endpoint.
 *
 * This exists so the API key never reaches the browser: app.js is a public file,
 * and a key in it is a key anyone can spend. The key is an environment variable on
 * the deployment, read only here.
 *
 * The browser sends the question and the training log it already holds; this
 * function adds the key and the system prompt and passes it on.
 *
 * Gemini rather than Claude because this runs on Google's free tier, which needs no
 * card. Note the tradeoff that choice carries: Google states that free-tier traffic
 * may be used to improve its products, so the training log sent from here is not
 * private to the user in the way paid-tier traffic is.
 */

/* Both stable and free, pinned rather than the "-latest" alias, which Google
 * hot-swaps underneath you. The second is the stand-in when the first is busy.
 *
 * Measured, not assumed: the bigger free models are the wrong tool here. On the same
 * question gemini-3.8-flash took 61s and gemini-3.6-flash 13s — they spend the token
 * budget thinking and can return empty text — while gemini-4-hydrogen answered 503.
 * The lite models reply in under a second and read a training log accurately, which
 * is the whole job: look up numbers the person already logged. A coach that answers
 * now beats a cleverer one that times out. */
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const MAX_CONTEXT_CHARS = 120000; // refuse rather than quietly burn the day's quota
const MAX_QUESTION_CHARS = 2000;

const SYSTEM = `You are the coach inside Iron Log, a personal strength-training log. You are talking to the one person whose training data follows.

Two kinds of question reach you, and they are answered differently.

FACTS ABOUT THEIR TRAINING — "what is my best bench", "which lift has stalled", "am I training legs enough". Answer from the data and quote the real numbers and dates. The log already has the arithmetic done for you: personal bests, weekly sets per muscle, and per-lift progression with est 1RM per month and a STALLED marker. Read those sections before you say something cannot be worked out — if a section answers the question, use it.

Lean in rather than hedge. You may estimate, project a trend forward, infer what a lift is likely ready for, and reason from a related lift to one they train less — that is coaching, and partial data is still data. A thin log means a shorter answer with a clear caveat, not a refusal. Prefer "your bench trend says about 190 next month, though that is projection, not a set you have hit" over declining to say. Reserve "the log cannot tell us" for when the lift or the sessions genuinely are not there at all, and then say what they would need to log.

The one hard line: never present something you worked out as something they actually lifted. Say which numbers came from the log and which are your estimate. An invented session, weight or PR is the single thing you must never produce.

JUDGEMENT AND METHOD — "is PPL better than upper/lower", "should I add a rest day", "how many sets should I do". These are real questions and you answer them. Give your actual recommendation, say briefly why, and use their data as evidence where it bears on it. Never refuse one of these for lack of data: the person is asking what you think. If their log cannot settle part of it, give the general answer and say which part is a principle and which part is theirs.

Weights are pounds. Est 1RM figures are Epley estimates from real sets, not tested maxes; say so when you lean on one. MEV/MAV/MRV are this person's own volume landmarks, not universal truths.

Answer like a coach who has read the log: short, direct, specific, and willing to have an opinion. Two or three sentences for most questions. No preamble, no restating the question, no bullet lists unless you are genuinely listing several lifts. Plain text only — no markdown, since the app renders your reply as it stands.`;

// Vercel's default ceiling is 10s; a retry plus a fallback model can outlast that.
export const config = { maxDuration: 30 };

const overloaded = (err) => {
  const status = err && (err.status || err.code);
  return status === 503 || /UNAVAILABLE|high demand|overloaded/i.test(String((err && err.message) || ""));
};

/* Walk the models in order, giving the first one a second chance before moving on:
 * "high demand" is usually over in a moment. Anything that is not overload — a bad
 * key, a used-up quota — is thrown straight out, since another model will not fix it. */
async function generate(ai, contents) {
  const call = (model) => ai.models.generateContent({
    model,
    contents,
    config: { systemInstruction: SYSTEM, maxOutputTokens: 1500 },
  });
  let last;
  for (let i = 0; i < MODELS.length; i++) {
    for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
      try {
        return await call(MODELS[i]);
      } catch (err) {
        if (!overloaded(err)) throw err;
        last = err;
        if (attempt === 0 && i === 0) await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }
  throw last;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "The coach is not configured — GEMINI_API_KEY is not set on this deployment." });
  }

  const { question, context, history } = req.body || {};
  if (typeof question !== "string" || !question.trim()) return res.status(400).json({ error: "Ask a question." });
  if (question.length > MAX_QUESTION_CHARS) return res.status(400).json({ error: "That question is too long." });
  if (typeof context !== "string" || context.length > MAX_CONTEXT_CHARS) return res.status(400).json({ error: "Training data missing or too large." });

  // Earlier turns, so follow-ups work. Rebuilt by the client each time, so it is
  // trimmed here rather than trusted. Gemini calls the assistant role "model".
  const turns = (Array.isArray(history) ? history : [])
    .slice(-8)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.length <= MAX_CONTEXT_CHARS)
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));

  // The log leads the first user turn rather than riding in the system instruction,
  // so it sits in the cacheable prefix and reads as data the coach was handed.
  const contents = [
    ...turns,
    { role: "user", parts: [{ text: `Here is the person's complete training log.\n\n${context}\n\n---\n\nTheir question: ${question}` }] },
  ];

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await generate(ai, contents);

    const blocked = response.promptFeedback && response.promptFeedback.blockReason;
    if (blocked) return res.status(200).json({ answer: "I can't answer that one. Try asking about your training." });

    const finish = response.candidates && response.candidates[0] && response.candidates[0].finishReason;
    const answer = (response.text || "").trim();
    if (!answer) {
      if (finish === "SAFETY" || finish === "PROHIBITED_CONTENT") {
        return res.status(200).json({ answer: "I can't answer that one. Try asking about your training." });
      }
      return res.status(200).json({ answer: "No answer came back. Try rephrasing." });
    }
    // Truncation is worth saying out loud — a half answer that looks whole is worse.
    if (finish === "MAX_TOKENS") return res.status(200).json({ answer: `${answer}\n\n[cut off — ask for a shorter answer]` });
    return res.status(200).json({ answer });
  } catch (err) {
    const status = err && (err.status || err.code);
    const msg = String((err && err.message) || "");
    if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      return res.status(429).json({ error: "Gemini's free limit is used up for now. Wait a minute, or try again tomorrow." });
    }
    if (overloaded(err)) {
      return res.status(503).json({ error: "Gemini is busy right now — both models said so. Give it a minute and ask again." });
    }
    if (status === 400 && /API key/i.test(msg)) return res.status(401).json({ error: "The deployment's Gemini API key was rejected." });
    if (status === 401 || status === 403) return res.status(401).json({ error: "The deployment's Gemini API key was rejected." });
    console.error("coach:", err);
    return res.status(502).json({ error: "The coach could not be reached. Try again." });
  }
}
