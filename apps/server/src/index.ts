import http from "http";
import { makeApp } from "./app";
import { attachWsServer } from "./ws/server";
import { PORT } from "./config/env";

const app = makeApp();
const server = http.createServer(app);

attachWsServer(server);

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server running on http://localhost:${PORT}`);
});
