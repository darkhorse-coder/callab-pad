import express from "express";
import cors from "cors";
import { docsRouter } from "./routes/docs";

export function makeApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/api/docs", docsRouter);

  return app;
}
