import { WebSocketServer } from "ws";
import type WebSocket from "ws";
import { ClientMsgSchema } from "./protocol";
import { getRoom, removeIfEmpty } from "./rooms";
import { applyPatch } from "./ops";
import { getDoc, updateDoc } from "../services/docs.service";
import type { ServerToClientMsg, OpMsg } from "@collabpad/shared";

function send(ws: WebSocket, msg: ServerToClientMsg) {
  ws.send(JSON.stringify(msg));
}

function broadcast(docId: string, msg: ServerToClientMsg) {
  const room = getRoom(docId);
  const payload = JSON.stringify(msg);
  for (const client of room.users.keys()) {
    if (client.readyState === client.OPEN) client.send(payload);
  }
}

export function attachWsServer(httpServer: any) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws: WebSocket) => {
    let currentDocId: string | null = null;
    let currentClientId: string | null = null;

    ws.on("message", async (data) => {
      let parsed: any;
      try {
        parsed = JSON.parse(String(data));
      } catch {
        return;
      }
      const res = ClientMsgSchema.safeParse(parsed);
      if (!res.success) return;

      const msg = res.data;

      if (msg.type === "join") {
        currentDocId = msg.docId;
        currentClientId = msg.clientId;

        const room = getRoom(currentDocId);
        room.users.set(ws, { clientId: currentClientId });

        const doc = await getDoc(currentDocId);
        if (!doc) {
          // If doc doesn't exist, disconnect. (Frontend should only join valid docs.)
          ws.close(1008, "Document not found");
          return;
        }

        // init to this socket
        send(ws, {
          type: "init",
          docId: currentDocId,
          content: doc.content,
          version: doc.version,
          users: Array.from(room.users.values()).map((u) => ({
            clientId: u.clientId,
          })),
        });

        // presence broadcast
        broadcast(currentDocId, {
          type: "presence",
          docId: currentDocId,
          users: Array.from(room.users.values()).map((u) => ({
            clientId: u.clientId,
          })),
        });

        return;
      }

      if (!currentDocId || !currentClientId) return;

      if (msg.type === "cursor") {
        broadcast(currentDocId, msg);
        return;
      }

      if (msg.type === "op") {
        const op = msg as OpMsg;
        const doc = await getDoc(currentDocId);
        if (!doc) return;

        // Force overwrite: allow client to resolve conflict explicitly by applying against current serverVersion
        if (op.force) {
          try {
            const next = applyPatch(doc.content, op.patch);
            const nextVersion = doc.version + 1;
            await updateDoc(currentDocId, next, nextVersion);
            broadcast(currentDocId, {
              type: "op_applied",
              docId: currentDocId,
              version: nextVersion,
              opId: op.opId,
              patch: op.patch,
              author: op.clientId,
              content: next,
            });
          } catch (e: any) {
            send(ws, {
              type: "conflict",
              docId: currentDocId,
              serverContent: doc.content,
              serverVersion: doc.version,
              reason: e?.message || "Patch failed",
            });
          }
          return;
        }

        if (op.baseVersion !== doc.version) {
          send(ws, {
            type: "conflict",
            docId: currentDocId,
            serverContent: doc.content,
            serverVersion: doc.version,
            reason: `Version mismatch: client ${op.baseVersion} vs server ${doc.version}`,
          });
          return;
        }

        try {
          const next = applyPatch(doc.content, op.patch);
          const nextVersion = doc.version + 1;
          await updateDoc(currentDocId, next, nextVersion);

          broadcast(currentDocId, {
            type: "op_applied",
            docId: currentDocId,
            version: nextVersion,
            opId: op.opId,
            patch: op.patch,
            author: op.clientId,
            content: next,
          });
        } catch (e: any) {
          send(ws, {
            type: "conflict",
            docId: currentDocId,
            serverContent: doc.content,
            serverVersion: doc.version,
            reason: e?.message || "Patch failed",
          });
        }
      }
    });

    ws.on("close", () => {
      if (currentDocId) {
        const room = getRoom(currentDocId);
        room.users.delete(ws);
        broadcast(currentDocId, {
          type: "presence",
          docId: currentDocId,
          users: Array.from(room.users.values()).map((u) => ({
            clientId: u.clientId,
          })),
        });
        removeIfEmpty(currentDocId);
      }
    });
  });

  return wss;
}
