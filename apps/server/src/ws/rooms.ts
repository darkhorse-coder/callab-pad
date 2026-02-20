import type WebSocket from "ws";
import { ClientId } from "@collabpad/shared";

export type RoomState = {
  users: Map<WebSocket, { clientId: ClientId }>;
};

const rooms = new Map<string, RoomState>();

export function getRoom(docId: string): RoomState {
  let r = rooms.get(docId);
  if (!r) {
    r = { users: new Map() };
    rooms.set(docId, r);
  }
  return r;
}

export function removeIfEmpty(docId: string) {
  const r = rooms.get(docId);
  if (r && r.users.size === 0) rooms.delete(docId);
}
