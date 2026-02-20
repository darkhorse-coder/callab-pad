import http from "http";
import { makeApp } from "../src/app";
import { attachWsServer } from "../src/ws/server";

export async function startTestServer(port = 0) {
  const app = makeApp();
  const server = http.createServer(app);
  attachWsServer(server);

  await new Promise<void>((resolve) => server.listen(port, resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No address");
  const actualPort = address.port;
  return { server, port: actualPort, close: () => new Promise<void>((r) => server.close(() => r())) };
}
