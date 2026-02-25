import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { embedText } from "../utils/embeddings.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DOCS_PATH = path.join(__dirname, "..", "data", "docs.json");
const VECTOR_STORE_PATH = path.join(__dirname, "..", "data", "vector_store.json");

function chunkText(text, chunkSizeWords = 300, overlapWords = 50) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];

  let start = 0;
  let index = 0;
  while (start < words.length) {
    const end = Math.min(start + chunkSizeWords, words.length);
    const chunkWords = words.slice(start, end);
    chunks.push({
      index,
      content: chunkWords.join(" ")
    });
    index += 1;
    if (end === words.length) break;
    start = end - overlapWords;
    if (start < 0) start = 0;
  }

  return chunks;
}

async function main() {
  console.log("Loading docs from", DOCS_PATH);
  const raw = fs.readFileSync(DOCS_PATH, "utf-8");
  const docs = JSON.parse(raw);

  const vectorEntries = [];

  for (const doc of docs) {
    const chunks = chunkText(doc.content);
    console.log(`Doc ${doc.id} (${doc.title}) -> ${chunks.length} chunks`);

    for (const chunk of chunks) {
      const fullText = `${doc.title}\n\n${chunk.content}`;
      const embedding = await embedText(fullText);
      vectorEntries.push({
        id: `${doc.id}-${chunk.index}`,
        docId: doc.id,
        title: doc.title,
        chunkIndex: chunk.index,
        content: chunk.content,
        embedding
      });
    }
  }

  fs.writeFileSync(VECTOR_STORE_PATH, JSON.stringify(vectorEntries, null, 2), "utf-8");
  console.log(`Wrote ${vectorEntries.length} embedded chunks to ${VECTOR_STORE_PATH}`);
}

main().catch((err) => {
  console.error("Error during ingest:", err);
  process.exit(1);
});
