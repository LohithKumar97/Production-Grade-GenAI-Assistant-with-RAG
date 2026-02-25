import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import fetch from "node-fetch";
import { calculateCosineSimilarity } from "./utils/vector_math.js";
import { embedText } from "./utils/embeddings.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;

const VECTOR_STORE_PATH = path.join(__dirname, "data", "vector_store.json");
let VECTOR_STORE = [];

try {
  const raw = fs.readFileSync(VECTOR_STORE_PATH, "utf-8");
  VECTOR_STORE = JSON.parse(raw);
  console.log(`Loaded ${VECTOR_STORE.length} embedded chunks from vector_store.json`);
} catch (err) {
  console.warn("Could not load vector_store.json. Run `npm run ingest` first.", err.message);
}

// In-memory session store: sessionId -> [{ role, content, timestamp }]
const sessions = new Map();

function getSessionHistory(sessionId, maxPairs = 5) {
  const history = sessions.get(sessionId) || [];
  const lastMessages = history.slice(-maxPairs * 2); // user+assistant pairs
  return lastMessages;
}

function appendToSession(sessionId, role, content) {
  const history = sessions.get(sessionId) || [];
  history.push({
    role,
    content,
    timestamp: new Date().toISOString()
  });
  sessions.set(sessionId, history);
}

function buildGroundedPrompt({ retrievedChunks, history, userMessage }) {
  const contextText = retrievedChunks
    .map(
      (chunk, idx) =>
        `${idx + 1}. [Doc ${chunk.docId} - ${chunk.title} | score=${chunk.score.toFixed(
          3
        )}]\n${chunk.content}`
    )
    .join("\n\n");

  const historyText = history
    .map(
      (m) =>
        `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`
    )
    .join("\n");

  const systemPrompt = `
You are a helpful support assistant for a SaaS product.
Answer the question using ONLY the context provided below.
If the answer is not in the context, say you do not know and do NOT invent information.
Keep answers concise, clear, and directly address the question.
`.trim();

  return `
${systemPrompt}

CONTEXT:
${contextText}

CONVERSATION HISTORY (last few turns):
${historyText || "(no previous messages)"}

USER QUESTION:
${userMessage}

ANSWER:
`.trim();
}

async function callLLM(prompt) {
  const provider = process.env.LLM_PROVIDER || "openai"; // "openai" or "gemini"
  const temperature = Number(process.env.LLM_TEMPERATURE || "0.2");

  if (provider === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
    if (!apiKey) {
      throw new Error("Missing GEMINI_API_KEY");
    }
    const url = `https://generativelanguage.googleapis.com/v1/models/${model}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature
        }
      })
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini LLM error: ${res.status} ${errText}`);
    }
    const data = await res.json();
    const reply =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "I am sorry, but I could not generate a response.";
    const tokensUsed =
      data.usageMetadata?.totalTokenCount ||
      data.usageMetadata?.totalTokens ||
      null;
    return { reply, tokensUsed };
  }

  // Default: OpenAI-compatible chat completion
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY");
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature,
      messages: [
        {
          role: "user",
          content: prompt
        }
      ]
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI LLM error: ${res.status} ${errText}`);
  }

  const data = await res.json();
  const reply =
    data.choices?.[0]?.message?.content ||
    "I am sorry, but I could not generate a response.";
  const usage = data.usage || {};
  const tokensUsed =
    usage.total_tokens ||
    usage.totalTokens ||
    (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);

  return { reply, tokensUsed };
}

app.post("/api/chat", async (req, res) => {
  try {
    const { sessionId, message } = req.body || {};

    if (!sessionId || typeof sessionId !== "string") {
      return res.status(400).json({
        error: "Invalid sessionId",
        details: "sessionId is required and must be a string"
      });
    }

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "Invalid message",
        details: "message is required and must be a non-empty string"
      });
    }

    if (!Array.isArray(VECTOR_STORE) || VECTOR_STORE.length === 0) {
      return res.status(500).json({
        error: "Vector store not ready",
        details: "Run the ingest script to build embeddings before chatting."
      });
    }

    appendToSession(sessionId, "user", message);
    const history = getSessionHistory(sessionId, 5);

    const queryEmbedding = await embedText(message);

    const scored = VECTOR_STORE.map((entry) => {
      const score = calculateCosineSimilarity(queryEmbedding, entry.embedding);
      return { ...entry, score };
    })
      .filter((e) => e.score > 0.7)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const similarityThreshold = Number(
      process.env.SIMILARITY_THRESHOLD || "0.7"
    );

    if (scored.length === 0 || scored[0].score < similarityThreshold) {
      appendToSession(
        sessionId,
        "assistant",
        "I am not confident I have enough information in the knowledge base to answer that. Please contact support or check the help center."
      );
      return res.json({
        reply:
          "I am not confident I have enough information in the knowledge base to answer that. Please contact support or check the help center.",
        tokensUsed: 0,
        retrievedChunks: 0,
        similarityScores: []
      });
    }

    const prompt = buildGroundedPrompt({
      retrievedChunks: scored,
      history,
      userMessage: message
    });

    const { reply, tokensUsed } = await callLLM(prompt);

    appendToSession(sessionId, "assistant", reply);

    res.json({
      reply,
      tokensUsed: tokensUsed ?? null,
      retrievedChunks: scored.length,
      similarityScores: scored.map((s) => ({
        id: s.id,
        score: s.score
      }))
    });
  } catch (err) {
    console.error("Error in /api/chat:", err);
    const status = err.statusCode || 500;
    res.status(status).json({
      error: "ChatProcessingError",
      message: "Failed to process chat request",
      details: err.message
    });
  }
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    vectorStoreSize: VECTOR_STORE.length
  });
});

app.listen(PORT, () => {
  console.log(`RAG backend listening on http://localhost:${PORT}`);
});
