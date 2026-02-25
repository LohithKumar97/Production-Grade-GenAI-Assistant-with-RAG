## RAG Support Assistant

Production-style GenAI assistant that uses Retrieval-Augmented Generation (RAG) over a small support knowledge base (account, security, refunds, privacy, support SLAs).

The project is split into a Node.js backend (Express) and a React + Vite frontend.

### Architecture Overview

- **Backend (`backend/`)**
  - `data/docs.json`: Raw support docs (5–10 documents).
  - `data/vector_store.json`: Embedded document chunks (pre-computed).
  - `scripts/ingest.js`: Pre-processing script:
    - Chunks each document into ~300-word segments with 50-word overlap.
    - Calls the Embeddings API (OpenAI or Gemini) for every chunk.
    - Stores `{ docId, title, chunkIndex, content, embedding }` in `vector_store.json`.
  - `utils/embeddings.js`: Embedding helper that talks to OpenAI or Gemini depending on env.
  - `utils/vector_math.js`: Cosine similarity wrapper using `compute-cosine-similarity`.
  - `server.js`: Express API:
    - Loads `vector_store.json` into memory on startup.
    - Maintains in-memory conversation history keyed by `sessionId`.
    - Implements `POST /api/chat` for RAG-based chat.

- **Frontend (`frontend/`)**
  - React + Vite SPA.
  - `App.jsx`:
    - Manages `sessionId` in `localStorage`.
    - Tracks message history (user + assistant) and loading state.
    - Calls `/api/chat` with `{ sessionId, message }`.
  - Components:
    - `ChatWindow`, `MessageBubble`, `ChatInput` under `src/components/`.
  - Basic modern UI with a message list, input area, loading indicator, and “New Chat” button.

### RAG Workflow

1. **Pre-processing (offline)**
   - Author knowledge base in `backend/data/docs.json`.
   - Run `npm run ingest` in `backend`:
     - Each document is split into chunks of ~300 words with 50-word overlap to preserve context at chunk boundaries.
     - Each chunk (`title + content`) is sent to the Embeddings API.
     - The resulting vectors and metadata are stored in `vector_store.json`.

2. **Query-time (online)**
   - Frontend sends `POST /api/chat` with `{ sessionId, message }`.
   - Backend:
     - Embeds the **user query**.
     - Computes **cosine similarity** between the query vector and every chunk embedding in `vector_store.json` using `compute-cosine-similarity`.
     - Filters by a similarity threshold (`SIMILARITY_THRESHOLD`, default 0.7).
     - Sorts by similarity and picks the **top 3 chunks**.
     - If there is no sufficiently similar chunk, responds with a safe fallback: it says it does not have enough information instead of guessing.
     - Otherwise, builds a **grounded prompt** that includes:
       - A system-style instruction: “Use only the context below; if you don't know, say you don't know.”
       - The top chunks with their doc IDs and scores.
       - The last few conversation turns for context.
       - The current user question.
     - Calls the configured LLM (OpenAI or Gemini) with low temperature (default 0.2).
     - Returns structured JSON with:
       - `reply`
       - `tokensUsed` (if available from the API)
       - `retrievedChunks`
       - similarity scores (for debugging/logging).

### Embedding Strategy

- **Documents:**
  - Chunk size: ~300 words.
  - Overlap: 50 words between consecutive chunks for smoother context.
  - Input to embeddings API: `title + "\n\n" + chunk.content`.

- **Queries:**
  - Embed raw user question text using the same embedding model as documents.
  - Use **cosine similarity** to compare query embedding to all document embeddings.

### Similarity Search

- Implemented in `backend/utils/vector_math.js` using `compute-cosine-similarity`.
- Query steps:
  - Compute cosine similarity between query vector and each stored embedding.
  - Attach score to each chunk and sort descending.
  - Apply a similarity threshold (`SIMILARITY_THRESHOLD` env, default 0.7).
  - Take top 3 chunks as retrieval result.
- If no chunk passes threshold:
  - Backend returns a conservative message instead of calling the LLM, explicitly saying it lacks enough information (prevents hallucinations).

### Prompt Design

- The prompt (built in `server.js`) follows this structure:

  - System-style instruction:
    - “You are a helpful support assistant for a SaaS product.”
    - “Answer the question using ONLY the context provided below.”
    - “If the answer is not in the context, say you do not know and do NOT invent information.”
  - Context section:
    - Top retrieved chunks, each with doc ID, title, similarity score, and content.
  - Conversation history:
    - Last few user/assistant messages from the in-memory session map.
  - User question:
    - The latest user message.

- The **document context** has priority: the instructions explicitly tell the model not to override or invent beyond the context.

### API Contract

- **Endpoint:** `POST /api/chat`

- **Request:**

  ```json
  {
    "sessionId": "abc123",
    "message": "How can I reset my password?"
  }
  ```

- **Response:**

  ```json
  {
    "reply": "Users can reset their password from Settings > Security > Reset Password. A link is sent to your email and expires after 30 minutes.",
    "tokensUsed": 120,
    "retrievedChunks": 3,
    "similarityScores": [
      { "id": "2-0", "score": 0.86 }
    ]
  }
  ```

- **Error Handling:**
  - 400 for invalid `sessionId` or `message`.
  - 500 if vector store is missing or embeddings/LLM fail.
  - Structured JSON errors with `error`, `message`, and `details`.

### Frontend Behavior

- On load:
  - Reads `sessionId` from `localStorage` (key `ragSessionId`).
  - If missing, creates a new `sess_<random>_<timestamp>` and saves it.
- Chat:
  - Each sent message:
    - Adds a user bubble immediately.
    - Calls `/api/chat` with the same `sessionId` to keep the session consistent on the backend.
    - Shows a loading indicator while waiting for a response.
    - Appends the assistant reply bubble on success (with `retrievedChunks` and `tokensUsed` metadata).
    - Shows a friendly error + fallback assistant message if the request fails.
- “New Chat”:
  - Creates a new `sessionId`, updates `localStorage`, clears in-memory messages.

### Setup Instructions

#### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env and set your OpenAI or Gemini API keys and preferred models.

npm install
npm run ingest   # build vector_store.json from docs.json
npm run dev      # or: npm start
```

Backend will run on `http://localhost:4000` by default.

#### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend will run on `http://localhost:5173` and proxy `/api` requests to the backend.

### Notes

- Vector storage is implemented as a simple JSON file (`vector_store.json`) loaded into memory for fast similarity search.
- Conversation history is in-memory and per-process; in production this could be moved to Redis, a database, or another store.
- The design emphasizes **grounded answers**:
  - Retrieval happens **before** any LLM call.
  - If retrieval fails or is low-confidence, the system explicitly declines to answer instead of hallucinating.***
