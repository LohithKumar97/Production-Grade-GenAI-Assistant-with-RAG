import React, { useState } from "react";

export default function ChatInput({ onSend, disabled, loading }) {
  const [value, setValue] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    if (!value.trim() || disabled) return;
    onSend(value);
    setValue("");
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        gap: 8
      }}
    >
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={2}
        placeholder={
          disabled
            ? "Initializing session or waiting for response..."
            : "Ask a question about password reset, refunds, or security..."
        }
        style={{
          flex: 1,
          resize: "none",
          borderRadius: 8,
          border: "1px solid #1e293b",
          padding: 8,
          background: "#020617",
          color: "#e5e7eb",
          fontSize: 14
        }}
        disabled={disabled}
      />
      <button
        type="submit"
        disabled={disabled}
        style={{
          minWidth: 80,
          borderRadius: 999,
          border: "none",
          background: disabled ? "#1e293b" : "#22c55e",
          color: disabled ? "#64748b" : "#022c22",
          cursor: disabled ? "default" : "pointer",
          fontWeight: 600,
          fontSize: 14,
          padding: "0 14px"
        }}
      >
        {loading ? "..." : "Send"}
      </button>
    </form>
  );
}
