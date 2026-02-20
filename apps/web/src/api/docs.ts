export type DocListItem = { id: string; title: string; updatedAt: string; version: number };
export type Doc = { id: string; title: string; content: string; version: number; updatedAt: string };

export async function listDocs(): Promise<DocListItem[]> {
  const res = await fetch("/api/docs");
  if (!res.ok) throw new Error("Failed to list docs");
  return res.json();
}

export async function createDoc(title?: string): Promise<Doc> {
  const res = await fetch("/api/docs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title })
  });
  if (!res.ok) throw new Error("Failed to create doc");
  return res.json();
}

export async function getDoc(id: string): Promise<Doc> {
  const res = await fetch(`/api/docs/${id}`);
  if (!res.ok) throw new Error("Failed to fetch doc");
  return res.json();
}
