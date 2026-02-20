import { Router } from "express";
import { listDocs, createDoc, getDoc } from "../services/docs.service";

export const docsRouter = Router();

docsRouter.get("/", async (_req, res) => {
  const docs = await listDocs();
  res.json(docs);
});

docsRouter.post("/", async (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title : undefined;
  const doc = await createDoc(title);
  res.status(201).json(doc);
});

docsRouter.get("/:id", async (req, res) => {
  const doc = await getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "not_found" });
  res.json(doc);
});
