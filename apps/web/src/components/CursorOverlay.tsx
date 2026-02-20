import React from "react";
import { colorFromId } from "../utils/colorHash";

type Cursor = { start: number; end: number };

type Marker =
  | { kind: "text"; value: string }
  | { kind: "caret"; clientId: string }
  | { kind: "sel_start"; clientId: string }
  | { kind: "sel_end"; clientId: string };

export default function CursorOverlay({
  text,
  cursors,
  selfId,
  padding = 12,
  fontSize = 14,
  lineHeight = 1.5,
}: {
  text: string;
  cursors: Record<string, Cursor>;
  selfId: string;
  padding?: number;
  fontSize?: number;
  lineHeight?: number;
}) {
  // Collect marker events at character positions
  const events = new Map<number, Marker[]>();

  const addEvent = (pos: number, marker: Marker) => {
    const arr = events.get(pos) ?? [];
    arr.push(marker);
    events.set(pos, arr);
  };

  const clampToText = (n: number) => Math.max(0, Math.min(n, text.length));

  // Translate remote cursors into selection + caret events
  for (const [clientId, cur] of Object.entries(cursors)) {
    if (clientId === selfId) continue;

    const start = clampToText(cur.start);
    const end = clampToText(cur.end);

    if (start !== end) {
      const a = Math.min(start, end);
      const b = Math.max(start, end);
      addEvent(a, { kind: "sel_start", clientId });
      addEvent(b, { kind: "sel_end", clientId });
      addEvent(b, { kind: "caret", clientId }); // caret at selection end
    } else {
      addEvent(end, { kind: "caret", clientId });
    }
  }

  const positions = Array.from(events.keys()).sort((a, b) => a - b);

  // Build a token stream of text + markers, ordered for safe rendering
  const tokens: Marker[] = [];
  const emitText = (s: string) => {
    if (s) tokens.push({ kind: "text", value: s });
  };

  let lastIdx = 0;
  for (const pos of positions) {
    emitText(text.slice(lastIdx, pos));
    const markers = events.get(pos)!;

    // Order matters: close selections first, then open, then caret on top.
    for (const m of markers) if (m.kind === "sel_end") tokens.push(m);
    for (const m of markers) if (m.kind === "sel_start") tokens.push(m);
    for (const m of markers) if (m.kind === "caret") tokens.push(m);

    lastIdx = pos;
  }
  emitText(text.slice(lastIdx));

  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        padding,
        fontSize,
        lineHeight,
        fontFamily: "inherit",
        fontWeight: "inherit",
        letterSpacing: "inherit",
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        pointerEvents: "none",
        zIndex: 10,
        color: "transparent",
      }}
    >
      {renderWithStack(tokens, fontSize, lineHeight)}
    </div>
  );
}

function renderWithStack(
  tokens: Marker[],
  fontSize: number,
  lineHeight: number,
): React.ReactNode {
  type Frame = { key: string; clientId: string; children: React.ReactNode[] };

  const root: React.ReactNode[] = [];
  const stack: Frame[] = [];

  const pushNode = (node: React.ReactNode) => {
    const top = stack[stack.length - 1];
    if (top) top.children.push(node);
    else root.push(node);
  };

  let caretCounter = 0;
  let textCounter = 0;
  let selCounter = 0;

  for (const t of tokens) {
    if (t.kind === "text") {
      pushNode(
        <span key={`t-${textCounter++}`} style={{ color: "transparent" }}>
          {t.value}
        </span>,
      );
      continue;
    }

    if (t.kind === "sel_start") {
      stack.push({
        key: `sel-${selCounter++}-${t.clientId}`,
        clientId: t.clientId,
        children: [],
      });
      continue;
    }

    if (t.kind === "sel_end") {
      // Close the most recent open selection for this client (LIFO).
      const idx = findLastIndex(stack, (f) => f.clientId === t.clientId);
      if (idx === -1) continue;

      const frame = stack.splice(idx, 1)[0];
      const node = (
        <span
          key={frame.key}
          style={{
            background: selectionBg(frame.clientId),
            borderRadius: 4,
          }}
        >
          {frame.children}
        </span>
      );

      pushNode(node);
      continue;
    }

    // caret
    pushNode(
      <Caret
        key={`c-${caretCounter++}-${t.clientId}`}
        clientId={t.clientId}
        fontSize={fontSize}
        lineHeight={lineHeight}
      />,
    );
  }

  // Close any unclosed selections so content isn't dropped
  while (stack.length) {
    const frame = stack.pop()!;
    root.push(
      <span
        key={frame.key}
        style={{
          background: selectionBg(frame.clientId),
          borderRadius: 4,
        }}
      >
        {frame.children}
      </span>,
    );
  }

  return <>{root}</>;
}

function Caret({
  clientId,
  fontSize,
  lineHeight,
}: {
  clientId: string;
  fontSize: number;
  lineHeight: number;
}) {
  const color = colorFromId(clientId);
  return (
    <span
      title={clientId}
      style={{
        position: "relative",
        display: "inline-block",
        width: 0,
        height: `${fontSize * lineHeight}px`,
        borderLeft: `2px solid ${color}`,
        verticalAlign: "bottom",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: -2,
          left: -3,
          width: 6,
          height: 6,
          borderRadius: 999,
          background: color,
        }}
      />
      {"\u200b"}
    </span>
  );
}

function selectionBg(clientId: string) {
  const color = colorFromId(clientId); // expected "hsl(h, s%, l%)"
  const m = /hsl\((\d+),\s*([\d.]+)%,\s*([\d.]+)%\)/.exec(color);
  if (!m) return "rgba(0,0,0,0.08)";
  const h = Number(m[1]);
  const s = Number(m[2]);
  const l = Number(m[3]);
  return `hsla(${h}, ${s}%, ${l}%, 0.22)`;
}

function findLastIndex<T>(arr: T[], pred: (v: T) => boolean) {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (pred(arr[i])) return i;
  }
  return -1;
}
