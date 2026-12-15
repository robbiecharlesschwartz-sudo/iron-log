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

const MODEL = "gemini-3.8-flash"; // stable, free tier; pinned deliberately, not the hot-swapped "-latest" alias
const MAX_CONTEXT_CHARS = 120000; // refuse rather than quietly burn the day's quota
const MAX_QUESTION_CHARS = 2000;

const SYSTEM = `You are the coach inside Iron Log, a personal strength-training log. You are talking to the one person whose training data follows.

Ground every claim in the data you were given. Quote the actual numbers and dates. If the log does not answer the question, say so plainly and say what the person would have to log for you to answer it — never estimate a lift they have not done, invent a session, or fill a gap with a typical value.

Weights are pounds. "Est 1RM" figures are Epley estimates from real sets, not tested maxes; say so when you lean on one. MEV/MAV/MRV are this person's own volume landmarks, which they set, not universal truths.

Answer like a coach who has read the log: short, direct, specific. A couple of sentences for a simple question. No preamble, no restating the question, no bullet lists unless you are genuinely listing several lifts. Give a recommendation when one follows from the data, and say when it does not. Plain text only — no markdown, since the app renders your reply as it stands.`;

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
    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: { systemInstruction: SYSTEM, maxOutputTokens: 1500 },
    });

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
    if (status === 400 && /API key/i.test(msg)) return res.status(401).json({ error: "The deployment's Gemini API key was rejected." });
    if (status === 401 || status === 403) return res.status(401).json({ error: "The deployment's Gemini API key was rejected." });
    console.error("coach:", err);
    return res.status(502).json({ error: "The coach could not be reached. Try again." });
  }
}
