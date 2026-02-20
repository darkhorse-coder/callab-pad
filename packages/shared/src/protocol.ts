export type DocId = string;
export type ClientId = string;

export type RangePatch = {
  start: number; // inclusive
  end: number; // exclusive
  text: string;
};

export type JoinMsg = { type: "join"; docId: DocId; clientId: ClientId };
export type OpMsg = {
  type: "op";
  docId: DocId;
  clientId: ClientId;
  baseVersion: number;
  opId: string;
  patch: RangePatch;
  force?: boolean; // optional "overwrite" resolution
};
export type CursorMsg = {
  type: "cursor";
  docId: DocId;
  clientId: ClientId;
  cursor: { start: number; end: number };
};

export type ClientToServerMsg = JoinMsg | OpMsg | CursorMsg;

export type InitMsg = {
  type: "init";
  docId: DocId;
  content: string;
  version: number;
  users: Array<{ clientId: ClientId }>;
};

export type PresenceMsg = {
  type: "presence";
  docId: DocId;
  users: Array<{ clientId: ClientId }>;
};

export type OpAppliedMsg = {
  type: "op_applied";
  docId: DocId;
  version: number;
  opId: string;
  patch: RangePatch;
  author: ClientId;
  content: string;
};

export type ConflictMsg = {
  type: "conflict";
  docId: DocId;
  serverContent: string;
  serverVersion: number;
  reason: string;
};

export type ServerToClientMsg =
  | InitMsg
  | PresenceMsg
  | OpAppliedMsg
  | ConflictMsg
  | CursorMsg;
