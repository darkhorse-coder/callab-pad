import request from "supertest";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { startTestServer } from "./helpers";
import { prisma } from "../src/db/client";

let ctx: Awaited<ReturnType<typeof startTestServer>>;

beforeAll(async () => {
  // Ensure DB reachable
  await prisma.document.deleteMany();
  ctx = await startTestServer();
});

afterAll(async () => {
  await ctx.close();
  await prisma.$disconnect();
});

describe("Docs API", () => {
  it("creates and fetches a document", async () => {
    const createRes = await request(`http://localhost:${ctx.port}`)
      .post("/api/docs")
      .send({ title: "Test Doc" })
      .expect(201);

    expect(createRes.body.id).toBeTruthy();

    const getRes = await request(`http://localhost:${ctx.port}`)
      .get(`/api/docs/${createRes.body.id}`)
      .expect(200);

    expect(getRes.body.title).toBe("Test Doc");
    expect(getRes.body.content).toBe("");
    expect(getRes.body.version).toBe(1);
  });
});
