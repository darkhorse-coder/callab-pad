import React from "react";

export default function ConnectionBadge({ status }: { status: "connecting" | "open" | "closed" }) {
  const label = status === "open" ? "Live" : status === "connecting" ? "Connecting…" : "Reconnecting…";
  const bg = status === "open" ? "#e6ffed" : status === "connecting" ? "#fff7e6" : "#ffecec";
  const fg = status === "open" ? "#0a6" : status === "connecting" ? "#a60" : "#a00";
  return (
    <span style={{ fontSize: 12, padding: "4px 8px", borderRadius: 999, background: bg, color: fg, border: "1px solid rgba(0,0,0,0.06)" }}>
      {label}
    </span>
  );
}
