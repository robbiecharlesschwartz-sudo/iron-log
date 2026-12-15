import Anthropic from "@anthropic-ai/sdk";

/* The coach's question endpoint.
 *
 * This exists so the API key never reaches the browser: app.js is a public file,
 * and a key in it is a key anyone can spend. The key is a Vercel environment
 * variable, read only here.
 *
 * The browser sends the question and the training log it already holds; this
 * function adds the key and the system prompt and passes it on.
 */

const MODEL = "claude-haiku-5-5";
const MAX_CONTEXT_CHARS = 120000; // refuse rather than quietly bill for a huge paste
const MAX_QUESTION_CHARS = 2000;

const SYSTEM = `You are the coach inside Iron Log, a personal strength-training log. You are talking to the one person whose training data follows.

Ground every claim in the data you were given. Quote the actual numbers and dates. If the log does not answer the question, say so plainly and say what the person would have to log for you to answer it — never estimate a lift they have not done, invent a session, or fill a gap with a typical value.

Weights are pounds. "Est 1RM" figures are Epley estimates from real sets, not tested maxes; say so when you lean on one. MEV/MAV/MRV are this person's own volume landmarks, which they set, not universal truths.

Answer like a coach who has read the log: short, direct, specific. A couple of sentences for a simple question. No preamble, no restating the question, no bullet lists unless you are genuinely listing several lifts. Give a recommendation when one follows from the data, and say when it does not.`;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ error: "The coach is not configured — ANTHROPIC_API_KEY is not set on this deployment." });
  }

  const { question, context, history } = req.body || {};
  if (typeof question !== "string" || !question.trim()) return res.status(400).json({ error: "Ask a question." });
  if (question.length > MAX_QUESTION_CHARS) return res.status(400).json({ error: "That question is too long." });
  if (typeof context !== "string" || context.length > MAX_CONTEXT_CHARS) return res.status(400).json({ error: "Training data missing or too large." });

  // Earlier turns, so follow-ups work. Rebuilt from the client each time, so it
  // is trimmed here rather than trusted.
  const turns = Array.isArray(history) ? history.slice(-8).filter(
    (m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.length <= MAX_CONTEXT_CHARS
  ).map((m) => ({ role: m.role, content: m.content })) : [];

  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 1500,
      system: [
        { type: "text", text: SYSTEM },
        // The log is the big, stable part of every request — cache it so a
        // conversation of follow-ups is billed for it once, not per question.
        { type: "text", text: `Here is the person's complete training log.\n\n${context}`, cache_control: { type: "ephemeral" } },
      ],
      messages: [...turns, { role: "user", content: question }],
    });

    if (message.stop_reason === "refusal") {
      return res.status(200).json({ answer: "I can't answer that one. Try asking about your training." });
    }
    const answer = message.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    return res.status(200).json({ answer: answer || "No answer came back. Try rephrasing." });
  } catch (err) {
    const status = err && err.status;
    if (status === 429) return res.status(429).json({ error: "Rate limited by Anthropic. Wait a moment and ask again." });
    if (status === 401) return res.status(401).json({ error: "The deployment's Anthropic API key was rejected." });
    if (status === 400 && /credit|balance/i.test(String(err.message))) {
      return res.status(402).json({ error: "The Anthropic account is out of credit." });
    }
    console.error("coach:", err);
    return res.status(502).json({ error: "The coach could not be reached. Try again." });
  }
}
