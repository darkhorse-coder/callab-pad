import { prisma } from "../db/client";

export async function listDocs() {
  return prisma.document.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true, version: true }
  });
}

export async function createDoc(title?: string) {
  return prisma.document.create({
    data: { title: title?.trim() || "Untitled", content: "", version: 1 }
  });
}

export async function getDoc(id: string) {
  return prisma.document.findUnique({ where: { id } });
}

export async function updateDoc(id: string, content: string, version: number) {
  return prisma.document.update({
    where: { id },
    data: { content, version }
  });
}
