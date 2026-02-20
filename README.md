# CollabPad (prototype)

Real-time collaborative notes app (simplified Google Docs) using:
- **Backend**: Node.js + TypeScript + Express + ws
- **Frontend**: React + Vite
- **DB**: SQLite (via Prisma) for local dev

## Requirements covered
- Real-time sync via WebSockets
- Persistence via DB
- Presence count (real-time)
- Multiple documents (dashboard + editor routes)
- Conflict handling (versioned ops + explicit conflict response)
- Tests (API, WS sync, conflict)

---

## Quick start (local)

### 1) Install
From repo root:
```bash
yarn install
```

### 2) Setup database
```bash
yarn workspace @collabpad/server prisma migrate dev --name init
```

### 3) Run dev (server + web)
```bash
yarn dev
```

- Web: http://localhost:5173
- API: http://localhost:4000/api
- WS: ws://localhost:4000/ws

> In dev, the web app talks to the server via Vite proxy (see `apps/web/vite.config.ts`).

### 4) Run tests
```bash
yarn test
```

---

## Deploy notes (single service)
For production, you can build the web app and have the server serve `apps/web/dist`.
A simple approach:
```bash
yarn build
yarn workspace @collabpad/server start
```

You may want to switch SQLite to Postgres in production by updating `DATABASE_URL`
and running Prisma migrations.

---

## Conflict strategy (high level)
Clients send edits as **range-replace patches** with `baseVersion`.
Server only applies an op if `baseVersion === serverVersion`.
If not, server responds with `conflict` (latest content/version), so the client can
merge or prompt the user. This ensures we never silently drop edits.
