import React from "react";
import { colorFromId } from "../utils/colorHash";

export default function PresenceBar({ users }: { users: Array<{ clientId: string }> }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ fontSize: 12, color: "#444" }}>
        {users.length} user{users.length === 1 ? "" : "s"} editing
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {users.slice(0, 6).map((u) => (
          <div
            key={u.clientId}
            title={u.clientId}
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              background: colorFromId(u.clientId),
              boxShadow: "0 0 0 1px rgba(0,0,0,0.08)"
            }}
          />
        ))}
      </div>
    </div>
  );
}
