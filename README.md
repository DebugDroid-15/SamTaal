# SamTaal

**Sample-accurate synchronized listening rooms.**

SamTaal lets you create or join a listening room and play audio in tight synchronization across connected clients using a Next.js frontend and a Node.js + Socket.IO backend.

---

## Tech Stack

- **Frontend (`client/`):** Next.js 15, React 19, TypeScript, Tailwind CSS, `socket.io-client`, `lucide-react`
- **Backend (`server/`):** Node.js (>= 20), Express, Socket.IO, Multer, TypeScript

---

## Project Structure

```text
SamTaal/
├── client/          # Next.js frontend (port 3000)
├── server/          # Node.js + Express + Socket.IO backend (port 4000)
│   └── uploads/     # Local audio upload directory (gitignored)
├── package.json     # Root workspace scripts
├── LICENSE          # All Rights Reserved — Amar Khera
└── README.md
```

---

## Local Development

### Prerequisites

- **Node.js** `>= 20.0.0`
- **npm**

### Install Dependencies

```bash
npm install
npm install --prefix client
npm install --prefix server
```

### Run Both Server & Client

```bash
npm run dev
```

- **Client:** `http://localhost:3000`
- **Server:** `http://localhost:4000`

### Other Scripts

```bash
npm run dev:server   # Run only the backend
npm run dev:client   # Run only the frontend
npm run build        # Build both server and client
npm run typecheck    # Typecheck both server and client
```

---

## Environment Variables

### Client (`client/.env.local`)

```env
NEXT_PUBLIC_SERVER_URL=http://localhost:4000
```

### Server (`server/.env`)

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:3000
```

For production, set `CLIENT_ORIGIN` to a comma-separated list of allowed frontend origins (e.g. `https://your-app.vercel.app`).

---

## Deployment

- **Frontend:** Deploy `client/` to **Vercel** (set `NEXT_PUBLIC_SERVER_URL` to your backend URL).
- **Backend:** Deploy `server/` to a long-running Node host with WebSocket support (e.g., **Oracle Cloud Always Free**, **Railway**, **Fly.io**, or a VPS with PM2 + Caddy/Nginx).

---

## License

**All Rights Reserved.**  
Designed and Made by **Amar Khera** — December 2026.  
See [LICENSE](./LICENSE) for full terms.
