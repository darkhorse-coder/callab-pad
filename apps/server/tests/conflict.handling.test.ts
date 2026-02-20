import { describe, it, expect, beforeAll, afterAll } from "vitest";
import WebSocket from "ws";
import { startTestServer } from "./helpers";
import { prisma } from "../src/db/client";

let ctx: Awaited<ReturnType<typeof startTestServer>>;
let docId: string;

beforeAll(async () => {
  await prisma.document.deleteMany();
  const doc = await prisma.document.create({ data: { title: "Conflict Doc", content: "", version: 1 } });
  docId = doc.id;
  ctx = await startTestServer();
});

afterAll(async () => {
  await ctx.close();
  await prisma.$disconnect();
});

function once(ws: WebSocket, type: string, timeoutMs = 5000) {
  return new Promise<any>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    const handler = (data: WebSocket.RawData) => {
      const msg = JSON.parse(String(data));
      if (msg.type === type) {
        ws.off("message", handler);
        clearTimeout(t);
        resolve(msg);
      }
    };
    ws.on("message", handler);
  });
}

describe("Conflict handling", () => {
  it("rejects stale baseVersion with conflict (no silent overwrite)", async () => {
    const a = new WebSocket(`ws://localhost:${ctx.port}/ws`);
    const b = new WebSocket(`ws://localhost:${ctx.port}/ws`);

    await Promise.all([
      new Promise<void>((r) => a.on("open", () => r())),
      new Promise<void>((r) => b.on("open", () => r()))
    ]);

    a.send(JSON.stringify({ type: "join", docId, clientId: "A" }));
    b.send(JSON.stringify({ type: "join", docId, clientId: "B" }));

    await Promise.all([once(a, "init"), once(b, "init")]);

    // A applies op on v1 -> server v2
    a.send(JSON.stringify({
      type: "op",
      docId,
      clientId: "A",
      baseVersion: 1,
      opId: "opA",
      patch: { start: 0, end: 0, text: "A" }
    }));
    await once(a, "op_applied");

    // B tries op still on v1 -> conflict
    b.send(JSON.stringify({
      type: "op",
      docId,
      clientId: "B",
      baseVersion: 1,
      opId: "opB",
      patch: { start: 0, end: 0, text: "B" }
    }));
    const conflict = await once(b, "conflict");
    expect(conflict.serverVersion).toBe(2);

    const serverDoc = await prisma.document.findUnique({ where: { id: docId } });
    expect(serverDoc?.content).toBe("A");

    a.close(); b.close();
  });
});
