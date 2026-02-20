import React from "react";
import { Routes, Route, Link } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import DocEditor from "./pages/DocEditor";

export default function App() {
  return (
    <div style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", padding: 16, maxWidth: 900, margin: "0 auto" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <Link to="/" style={{ textDecoration: "none", color: "inherit" }}>
          <h2 style={{ margin: 0 }}>CollabPad</h2>
        </Link>
        <span style={{ fontSize: 12, color: "#555" }}>Real-time collaborative notes</span>
      </header>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/docs/:id" element={<DocEditor />} />
      </Routes>
    </div>
  );
}
