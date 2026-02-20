import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getDoc } from "../api/docs";
import { CollabWsClient } from "../ws/client";
import type { ServerToClientMsg, RangePatch } from "@collabpad/shared";
import PresenceBar from "../components/PresenceBar";
import ConnectionBadge from "../components/ConnectionBadge";
import { computeRangePatch } from "../utils/diffPatch";
import CursorOverlay from "../components/CursorOverlay";

function uuid() {
  return Math.random().toString(16).slice(2) + "-" + Date.now().toString(16);
}

type Cursor = { start: number; end: number };

const EDITOR_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

export default function DocEditor() {
  const { id } = useParams();
  const docId = id!;

  const clientId = useMemo(() => {
    const k = "collabpad_client_id";
    const existing = localStorage.getItem(k);
    if (existing) return existing;
    const next = "user-" + Math.random().toString(36).slice(2, 8);
    localStorage.setItem(k, next);
    return next;
  }, []);

  const [title, setTitle] = useState("Loading…");
  const [text, setText] = useState("");
  const [serverVersion, setServerVersion] = useState(1);
  const [users, setUsers] = useState<Array<{ clientId: string }>>([]);
  const [status, setStatus] = useState<"connecting" | "open" | "closed">(
    "connecting",
  );

  const [notice, setNotice] = useState<string | null>(null);
  const [remoteCursors, setRemoteCursors] = useState<Record<string, Cursor>>(
    {},
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const overlayInnerRef = useRef<HTMLDivElement | null>(null);

  const lastCursorSentAtRef = useRef(0);

  const wsRef = useRef<CollabWsClient | null>(null);
  const suppressSendRef = useRef(false);

  const textRef = useRef("");
  const serverVersionRef = useRef(serverVersion);

  const pendingOpsRef = useRef<Array<{ opId: string; patch: RangePatch }>>([]);
  const inFlightRef = useRef<{ opId: string } | null>(null);

  const draftBackupRef = useRef<string>("");

  useEffect(() => {
    serverVersionRef.current = serverVersion;
  }, [serverVersion]);

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  // ---- Scroll syncing (textarea scroll => overlay transform) ----
  function syncOverlayScroll() {
    const ta = textareaRef.current;
    const overlay = overlayInnerRef.current;
    if (!ta || !overlay) return;
    overlay.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
  }

  useEffect(() => {
    syncOverlayScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // ---- Preserve selection & scroll while applying server text ----
  function preserveSelectionWhile(apply: () => void) {
    const ta = textareaRef.current;
    if (!ta) {
      apply();
      return;
    }

    const wasFocused = document.activeElement === ta;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    const scrollTop = ta.scrollTop;
    const scrollLeft = ta.scrollLeft;

    apply();

    requestAnimationFrame(() => {
      const ta2 = textareaRef.current;
      if (!ta2) return;

      // restore scroll first
      ta2.scrollTop = scrollTop;
      ta2.scrollLeft = scrollLeft;
      syncOverlayScroll();

      // restore selection only if user was focused
      if (wasFocused) {
        try {
          ta2.setSelectionRange(start, end);
        } catch {
          // ignore
        }
      }
    });
  }

  // ---- Helper refs to avoid WS effect depending on functions ----
  const sendCursorRef = useRef<() => void>(() => {});
  const flushQueueRef = useRef<() => void>(() => {});
  const clampCursorsRef = useRef<(nextText: string) => void>(() => {});

  clampCursorsRef.current = (nextText: string) => {
    const clamp = (n: number) => Math.max(0, Math.min(n, nextText.length));
    setRemoteCursors((prev) => {
      const out: typeof prev = {};
      for (const [k, v] of Object.entries(prev)) {
        out[k] = { start: clamp(v.start), end: clamp(v.end) };
      }
      return out;
    });
  };

  flushQueueRef.current = () => {
    if (inFlightRef.current) return;
    const next = pendingOpsRef.current[0];
    if (!next) return;

    inFlightRef.current = { opId: next.opId };
    wsRef.current?.send({
      type: "op",
      docId,
      clientId,
      baseVersion: serverVersionRef.current,
      opId: next.opId,
      patch: next.patch,
    });
  };

  // IMPORTANT: do NOT gate on status; CollabWsClient queues until open.
  sendCursorRef.current = () => {
    const el = textareaRef.current;
    const ws = wsRef.current;
    if (!el || !ws) return;

    const now = Date.now();
    if (now - lastCursorSentAtRef.current < 50) return; // ~20fps
    lastCursorSentAtRef.current = now;

    ws.send({
      type: "cursor",
      docId,
      clientId,
      cursor: {
        start: el.selectionStart ?? 0,
        end: el.selectionEnd ?? 0,
      },
    });
  };

  const fireCursor = () => sendCursorRef.current();

  // ---- Load doc ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const doc = await getDoc(docId);
      if (cancelled) return;
      setTitle(doc.title);

      preserveSelectionWhile(() => {
        suppressSendRef.current = true;
        setText(doc.content);
        suppressSendRef.current = false;
      });

      setServerVersion(doc.version);
      serverVersionRef.current = doc.version;
      textRef.current = doc.content;

      requestAnimationFrame(() => sendCursorRef.current());
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  const wsUrl = (import.meta as any).env.DEV
    ? "ws://127.0.0.1:4000/ws"
    : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;

  // ---- WS connection (stable deps only) ----
  useEffect(() => {
    const ws = new CollabWsClient(wsUrl, {
      onMessage: (msg: ServerToClientMsg) => {
        if (msg.type === "init") {
          if (msg.docId !== docId) return;

          pendingOpsRef.current = [];
          inFlightRef.current = null;

          preserveSelectionWhile(() => {
            suppressSendRef.current = true;
            setText(msg.content);
            suppressSendRef.current = false;
          });

          setServerVersion(msg.version);
          serverVersionRef.current = msg.version;
          textRef.current = msg.content;

          setUsers(msg.users);
          setNotice(null);
          setRemoteCursors({});
          clampCursorsRef.current(msg.content);

          // Send cursor once after init (do NOT send on every op_applied)
          requestAnimationFrame(() => sendCursorRef.current());
          return;
        }

        if (msg.type === "cursor") {
          if (msg.docId !== docId) return;
          if (msg.clientId === clientId) return;

          const clamp = (n: number) =>
            Math.max(0, Math.min(n, textRef.current.length));

          setRemoteCursors((prev) => ({
            ...prev,
            [msg.clientId]: {
              start: clamp(msg.cursor.start),
              end: clamp(msg.cursor.end),
            },
          }));
          return;
        }

        if (msg.type === "presence") {
          if (msg.docId !== docId) return;
          setUsers(msg.users);

          const alive = new Set(msg.users.map((u: {clientId: string}) => u.clientId));
          setRemoteCursors((prev) => {
            const next: typeof prev = {};
            for (const [k, v] of Object.entries(prev)) {
              if (alive.has(k)) next[k] = v;
            }
            return next;
          });
          return;
        }

        if (msg.type === "op_applied") {
          if (msg.docId !== docId) return;

          // backup true local draft before overwrite (for restore)
          const localDraftBefore = textRef.current;

          preserveSelectionWhile(() => {
            suppressSendRef.current = true;
            setText(msg.content);
            suppressSendRef.current = false;
          });

          setServerVersion(msg.version);
          serverVersionRef.current = msg.version;
          textRef.current = msg.content;
          clampCursorsRef.current(msg.content);

          if (msg.author === clientId) {
            const inflight = inFlightRef.current;
            if (inflight && inflight.opId === msg.opId) {
              const head = pendingOpsRef.current[0];
              if (head && head.opId === msg.opId) pendingOpsRef.current.shift();
              inFlightRef.current = null;
              flushQueueRef.current();
            }
          } else {
            // remote change: clear unsent ops to avoid index drift
            if (pendingOpsRef.current.length > 0 || inFlightRef.current) {
              draftBackupRef.current = localDraftBefore;
              pendingOpsRef.current = [];
              inFlightRef.current = null;
              setNotice(
                "Another user updated the doc. Your unsent local keystrokes were cleared to avoid conflicts. You can restore your previous draft if needed.",
              );
            }
          }

          // NOTE: no auto sendCursor here; only user actions should move cursor.
          return;
        }

        if (msg.type === "conflict") {
          if (msg.docId !== docId) return;

          draftBackupRef.current = textRef.current;
          pendingOpsRef.current = [];
          inFlightRef.current = null;

          preserveSelectionWhile(() => {
            suppressSendRef.current = true;
            setText(msg.serverContent);
            suppressSendRef.current = false;
          });

          setServerVersion(msg.serverVersion);
          serverVersionRef.current = msg.serverVersion;
          textRef.current = msg.serverContent;
          clampCursorsRef.current(msg.serverContent);

          setNotice(
            "Conflict detected and we re-synced to the server. Your previous draft is saved locally—click “Restore my draft” if you want it back.",
          );

          return;
        }
      },
      onStatus: setStatus,
    });

    wsRef.current = ws;
    ws.connect();

    // Join can be queued until open
    ws.send({ type: "join", docId, clientId });

    // initial cursor (queued if not open yet)
    requestAnimationFrame(() => sendCursorRef.current());

    return () => ws.close();
  }, [docId, clientId, wsUrl]);

  function onChange(next: string) {
    const patch = computeRangePatch(text, next);
    setText(next);

    if (suppressSendRef.current) return;
    if (patch.text === "" && patch.start === 0 && patch.end === 0) return;

    const opId = uuid();
    pendingOpsRef.current.push({ opId, patch });

    flushQueueRef.current();
    fireCursor(); // user typed => cursor moved
  }

  function restoreDraft() {
    if (!draftBackupRef.current) return;

    preserveSelectionWhile(() => {
      suppressSendRef.current = true;
      setText(draftBackupRef.current);
      suppressSendRef.current = false;
    });

    textRef.current = draftBackupRef.current;
    setNotice("Draft restored locally. Keep typing to send updates.");
    requestAnimationFrame(() => sendCursorRef.current());
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Link to="/" style={{ fontSize: 12 }}>
            ← Back
          </Link>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <span style={{ fontSize: 12, color: "#666" }}>v{serverVersion}</span>
        </div>

        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <PresenceBar users={users} />
          <ConnectionBadge status={status} />
        </div>
      </div>

      {notice && (
        <div
          style={{
            marginBottom: 10,
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid #f0e3a6",
            background: "#fff9db",
            color: "#5c4b00",
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
          }}
        >
          <div style={{ fontSize: 12 }}>{notice}</div>
          <div style={{ display: "flex", gap: 8 }}>
            {draftBackupRef.current && (
              <button
                onClick={restoreDraft}
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "1px solid #e6d48a",
                  background: "white",
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                Restore my draft
              </button>
            )}
            <button
              onClick={() => setNotice(null)}
              style={{
                padding: "6px 10px",
                borderRadius: 8,
                border: "1px solid #e6d48a",
                background: "white",
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div
        style={{
          position: "relative",
          overflow: "hidden",
          fontFamily: EDITOR_FONT, // ✅ ensure overlay + textarea match
        }}
      >
        {/* This wrapper is what we translate to match textarea scroll */}
        <div
          ref={overlayInnerRef}
          style={{
            position: "absolute",
            inset: 0,
            willChange: "transform",
          }}
        >
          <CursorOverlay
            text={text}
            cursors={remoteCursors}
            selfId={clientId}
            padding={12}
            fontSize={14}
            lineHeight={1.5}
          />
        </div>

        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncOverlayScroll}
          onSelect={fireCursor}
          onKeyDown={fireCursor}
          onKeyUp={fireCursor}
          onMouseUp={fireCursor}
          onFocus={fireCursor}
          onClick={fireCursor}
          style={{
            width: "100%",
            minHeight: "60vh",
            padding: 12,
            fontSize: 14,
            lineHeight: 1.5,
            fontFamily: EDITOR_FONT,
            borderRadius: 12,
            border: "1px solid #ddd",
            outline: "none",
            resize: "vertical",
            background: "transparent",
            position: "relative",
            zIndex: 1,
          }}
          placeholder="Start typing… open this same doc in another tab to see live sync."
        />
      </div>

      <div style={{ marginTop: 10, fontSize: 12, color: "#666" }}>
        Tip: open this URL in a second window to test real-time editing.
      </div>
    </div>
  );
}
