import { describe, it, expect, beforeAll, afterAll } from "vitest";
import WebSocket from "ws";
import { startTestServer } from "./helpers";
import { prisma } from "../src/db/client";

let ctx: Awaited<ReturnType<typeof startTestServer>>;
let docId: string;

beforeAll(async () => {
  await prisma.document.deleteMany();
  const doc = await prisma.document.create({ data: { title: "WS Doc", content: "", version: 1 } });
  docId = doc.id;
  ctx = await startTestServer();
});

afterAll(async () => {
  await ctx.close();
  await prisma.$disconnect();
});

function waitFor(ws: WebSocket, type: string, timeoutMs = 5000) {
  return new Promise<any>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    ws.on("message", (data) => {
      const msg = JSON.parse(String(data));
      if (msg.type === type) {
        clearTimeout(t);
        resolve(msg);
      }
    });
  });
}

describe("WS sync", () => {
  it("broadcasts op_applied to other client", async () => {
    const a = new WebSocket(`ws://localhost:${ctx.port}/ws`);
    const b = new WebSocket(`ws://localhost:${ctx.port}/ws`);

    await Promise.all([
      new Promise<void>((r) => a.on("open", () => r())),
      new Promise<void>((r) => b.on("open", () => r()))
    ]);

    a.send(JSON.stringify({ type: "join", docId, clientId: "A" }));
    b.send(JSON.stringify({ type: "join", docId, clientId: "B" }));

    await Promise.all([waitFor(a, "init"), waitFor(b, "init")]);

    // A inserts "hi"
    a.send(JSON.stringify({
      type: "op",
      docId,
      clientId: "A",
      baseVersion: 1,
      opId: "op1",
      patch: { start: 0, end: 0, text: "hi" }
    }));

    const msgB = await waitFor(b, "op_applied");
    expect(msgB.patch.text).toBe("hi");
    expect(msgB.version).toBe(2);

    a.close(); b.close();
  });
});
