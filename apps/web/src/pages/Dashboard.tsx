import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listDocs, createDoc, type DocListItem } from "../api/docs";

export default function Dashboard() {
  const [docs, setDocs] = useState<DocListItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      setDocs(await listDocs());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function onCreate() {
    const doc = await createDoc("New Doc");
    // navigate by link click-ish
    window.location.href = `/docs/${doc.id}`;
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>Documents</h3>
        <button onClick={onCreate} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #ddd", background: "white", cursor: "pointer" }}>
          + New document
        </button>
      </div>

      {loading ? (
        <div style={{ color: "#666" }}>Loading…</div>
      ) : docs.length === 0 ? (
        <div style={{ color: "#666" }}>No documents yet. Create one.</div>
      ) : (
        <div style={{ border: "1px solid #eee", borderRadius: 12, overflow: "hidden" }}>
          {docs.map((d) => (
            <Link
              key={d.id}
              to={`/docs/${d.id}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: 12,
                textDecoration: "none",
                color: "inherit",
                borderBottom: "1px solid #f2f2f2"
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>{d.title}</div>
                <div style={{ fontSize: 12, color: "#666" }}>
                  Last edited: {new Date(d.updatedAt).toLocaleString()}
                </div>
              </div>
              <div style={{ fontSize: 12, color: "#666", alignSelf: "center" }}>v{d.version}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
