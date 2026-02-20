import type { ClientToServerMsg, ServerToClientMsg } from "@collabpad/shared";

type Handlers = {
  onMessage: (msg: ServerToClientMsg) => void;
  onStatus: (status: "connecting" | "open" | "closed") => void;
};

export class CollabWsClient {
  private ws: WebSocket | null = null;
  private handlers: Handlers;
  private queue: ClientToServerMsg[] = [];
  private reconnectAttempts = 0;
  private url: string;

  private shouldReconnect = true;
  private reconnectTimer: number | null = null;

  constructor(url: string, handlers: Handlers) {
    this.url = url;
    this.handlers = handlers;
  }

  connect() {
    if (!this.shouldReconnect) return;

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.handlers.onStatus("connecting");
    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.handlers.onStatus("open");

      // flush queue
      const q = this.queue;
      this.queue = [];
      for (const msg of q) this.send(msg);
    };

    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerToClientMsg;
        this.handlers.onMessage(msg);
      } catch {
        // ignore
      }
    };

    this.ws.onclose = () => {
      this.handlers.onStatus("closed");
      if (!this.shouldReconnect) return; // ✅ IMPORTANT
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      // let onclose handle reconnection
    };
  }

  private scheduleReconnect() {
    if (!this.shouldReconnect) return;
    if (this.reconnectTimer) return; // don’t stack timers

    const attempt = Math.min(this.reconnectAttempts++, 6);
    const delay = [250, 500, 1000, 2000, 5000, 5000, 5000][attempt] ?? 5000;

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  send(msg: ClientToServerMsg) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.queue.push(msg);
      return;
    }
    this.ws.send(JSON.stringify(msg));
  }

  close() {
    // ✅ stop any future reconnects and clear timers
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // close current socket if present
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
    this.queue = [];
  }
}
