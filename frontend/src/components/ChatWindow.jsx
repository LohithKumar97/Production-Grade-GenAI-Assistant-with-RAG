import React from "react";
import MessageBubble from "./MessageBubble.jsx";

export default function ChatWindow({ messages, loading }) {
  return (
    <div
      style={{
        flex: 1,
        overflowY: "auto",
        padding: "8px 4px",
        display: "flex",
        flexDirection: "column",
        gap: 8
      }}
    >
      {messages.length === 0 && !loading && (
        <div
          style={{
            marginTop: "40px",
            textAlign: "center",
            fontSize: 14,
            color: "#64748b"
          }}
        >
          Ask a question about account, security, refunds, or support policies.
        </div>
      )}
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} />
      ))}
      {loading && (
        <div
          style={{
            marginTop: 8,
            textAlign: "left",
            fontSize: 12,
            color: "#94a3b8"
          }}
        >
          Assistant is thinking...
        </div>
      )}
    </div>
  );
}
