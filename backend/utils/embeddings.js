import fetch from "node-fetch";

const PROVIDER = process.env.EMBEDDING_PROVIDER || "openai"; // "openai" or "gemini"
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_EMBEDDING_MODEL =
  process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || "text-embedding-004";

export async function embedText(text) {
  if (!text || typeof text !== "string") {
    throw new Error("embedText: text must be a non-empty string");
  }

  if (PROVIDER === "gemini") {
    if (!GEMINI_API_KEY) {
      throw new Error("Missing GEMINI_API_KEY");
    }
    const url = `https://generativelanguage.googleapis.com/v1/models/${GEMINI_EMBEDDING_MODEL}:embedContent?key=${GEMINI_API_KEY}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        content: { parts: [{ text }] }
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini embeddings error: ${res.status} ${errText}`);
    }

    const data = await res.json();
    return data.embedding?.values || data.embedding?.value || [];
  }

  // Default: OpenAI-compatible embeddings API
  if (!OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY");
  }

  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      input: text,
      model: OPENAI_EMBEDDING_MODEL
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI embeddings error: ${res.status} ${errText}`);
  }

  const data = await res.json();
  return data.data?.[0]?.embedding || [];
}
