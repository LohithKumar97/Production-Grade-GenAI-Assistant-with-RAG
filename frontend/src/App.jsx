import React, { useEffect, useMemo, useRef, useState } from "react";
import ChatWindow from "./components/ChatWindow.jsx";
import ChatInput from "./components/ChatInput.jsx";

function createSessionId() {
  return (
    "sess_" +
    Math.random().toString(36).slice(2) +
    Date.now().toString(36)
  );
}

export default function App() {
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    let existing = window.localStorage.getItem("ragSessionId");
    if (!existing) {
      existing = createSessionId();
      window.localStorage.setItem("ragSessionId", existing);
    }
    setSessionId(existing);
  }, []);

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading]);

  const canSend = useMemo(() => !!sessionId && !loading, [sessionId, loading]);

  async function handleSend(messageText) {
    if (!messageText.trim() || !sessionId) return;
    setError("");

    const userMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: messageText.trim()
    };
    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          sessionId,
          message: messageText.trim()
        })
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.details || errBody.message || "Request failed");
      }

      const data = await res.json();
      const assistantMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        meta: {
          tokensUsed: data.tokensUsed,
          retrievedChunks: data.retrievedChunks
        }
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      console.error("Chat error", err);
      setError(err.message || "Something went wrong talking to the server.");
      const assistantMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: "Sorry, I ran into an error while processing your request."
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } finally {
      setLoading(false);
    }
  }

  function handleNewChat() {
    const newSession = createSessionId();
    window.localStorage.setItem("ragSessionId", newSession);
    setSessionId(newSession);
    setMessages([]);
    setError("");
  }

  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "#0f172a",
        color: "#e5e7eb"
      }}
    >
      <header
        style={{
          padding: "12px 20px",
          borderBottom: "1px solid #1e293b",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }}
      >
        <div>
          <div style={{ fontWeight: 600 }}>RAG Support Assistant</div>
          <div style={{ fontSize: 12, color: "#94a3b8" }}>
            Answers grounded in your support docs.
          </div>
        </div>
        <button
          onClick={handleNewChat}
          style={{
            fontSize: 12,
            padding: "6px 10px",
            borderRadius: 999,
            border: "1px solid #38bdf8",
            background: "transparent",
            color: "#e0f2fe",
            cursor: "pointer"
          }}
        >
          New Chat
        </button>
      </header>

      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          padding: "12px 16px",
          overflow: "hidden"
        }}
      >
        <ChatWindow messages={messages} loading={loading} />
        <div ref={bottomRef} />
      </main>

      <footer
        style={{
          borderTop: "1px solid #1e293b",
          padding: "10px 16px",
          background: "#020617"
        }}
      >
        {error && (
          <div
            style={{
              marginBottom: 8,
              fontSize: 12,
              color: "#fecaca"
            }}
          >
            {error}
          </div>
        )}
        <ChatInput onSend={handleSend} disabled={!canSend} loading={loading} />
        <div
          style={{
            marginTop: 6,
            fontSize: 10,
            color: "#64748b",
            display: "flex",
            justifyContent: "space-between"
          }}
        >
          <span>Session: {sessionId || "initializing..."}</span>
          <span>Context: RAG with embeddings & cosine similarity.</span>
        </div>
      </footer>
    </div>
  );
}
