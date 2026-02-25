import React from "react";

export default function MessageBubble({ message }) {
  const isUser = message.role === "user";
  return (
    <div
      style={{
        display: "flex",
        justifyContent: isUser ? "flex-end" : "flex-start"
      }}
    >
      <div
        style={{
          maxWidth: "70%",
          padding: "8px 10px",
          borderRadius: 12,
          borderBottomRightRadius: isUser ? 2 : 12,
          borderBottomLeftRadius: isUser ? 12 : 2,
          background: isUser ? "#38bdf8" : "#020617",
          color: isUser ? "#0f172a" : "#e5e7eb",
          fontSize: 14,
          whiteSpace: "pre-wrap"
        }}
      >
        {message.content}
        {message.meta && typeof message.meta.retrievedChunks === "number" && (
          <div
            style={{
              marginTop: 4,
              fontSize: 10,
              opacity: 0.8
            }}
          >
            retrievedChunks: {message.meta.retrievedChunks}{" "}
            {typeof message.meta.tokensUsed === "number" &&
              `| tokensUsed: ${message.meta.tokensUsed}`}
          </div>
        )}
      </div>
    </div>
  );
}
