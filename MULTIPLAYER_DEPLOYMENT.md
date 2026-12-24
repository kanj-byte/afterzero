# AFTERZERO Multiplayer Production Deployment Guide

This guide covers deploying the AFTERZERO Express + WebSocket (`ws`) multiplayer backend and Vite production frontend behind TLS with proper WebSocket upgrades.

---

## 1. Build & Run in Production

Install dependencies, build the static Vite bundle into `dist/`, and run the unified Node HTTP + WebSocket server:

```bash
npm ci
npm run build
NODE_ENV=production PORT=3000 npm start
```

- **HTTP + REST API**: `http://0.0.0.0:3000`
  - `GET /api/health` — liveness/readiness probe (`{ ok, rooms, players, creatorWorlds }`)
  - `GET /api/rooms` — open room list
  - `POST /api/matchmake` — open room matchmaking (`{ mode? }`)
  - `GET /api/creator-worlds`, `POST /api/creator-worlds` — Realm Zero blueprints
- **WebSocket endpoint**: `ws://<host>:3000/ws` (automatically switches to `wss://` when served over HTTPS)
- **Static assets**: `dist/` and `assets/` are served directly by `server.ts` when `NODE_ENV=production`.

For process supervision, run under `systemd`, `pm2`, or a container orchestrator with restart-on-failure enabled:

```bash
pm2 start "npx tsx server.ts" --name afterzero --env production
```

---

## 2. Firewall & Port Configuration

| Port | Protocol | Exposure | Purpose |
| --- | --- | --- | --- |
| `443` | TCP | Public | HTTPS frontend, REST API, and `wss://` WebSockets (terminated at proxy) |
| `80` | TCP | Public | HTTP → HTTPS redirect (and ACME / Let's Encrypt challenges) |
| `3000` | TCP | Localhost / Private VPC only | AFTERZERO Node server (`PORT=3000`) |

Keep port `3000` bound behind your reverse proxy or firewall so clients always connect via TLS on `443`.

---

## 3. Reverse Proxy & WebSocket Upgrade (Nginx)

WebSocket connections at `/ws` require HTTP/1.1 `Upgrade` and `Connection` headers plus long read/send timeouts so idle connections are not dropped prematurely.

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name play.afterzero.example;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name play.afterzero.example;

    ssl_certificate     /etc/letsencrypt/live/play.afterzero.example/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/play.afterzero.example/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    # Game frontend & REST endpoints
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Authoritative WebSocket endpoint
    location /ws {
        proxy_pass http://127.0.0.1:3000/ws;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Prevent proxy from closing active gameplay sockets
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
    }
}
```

Reload after testing syntax:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 4. Cloudflare Proxy & TLS (`wss://`)

If placing Cloudflare in front of Nginx or your origin server:

1. **Network → WebSockets**: Ensure **WebSockets** is enabled (ON by default on modern zones).
2. **SSL/TLS Mode**: Set to **Full (strict)** with a valid origin certificate (Let's Encrypt or Cloudflare Origin CA) so browser `wss://` upgrades terminate cleanly without mixed-content errors.
3. **Idle Timeouts**: Cloudflare closes proxied WebSockets after ~100 seconds of zero traffic. AFTERZERO clients transmit `player:state` (~15 Hz) and the server broadcasts `match:state` (1 Hz), which naturally keeps active room sockets alive.
4. **Rejoin Continuity**: If a client experiences an edge disconnect, `WebSocketMultiplayerClient` automatically reconnects with exponential backoff and sends its `rejoinToken` in `room:join`; the server preserves disconnected player state (`callsign`, `faction`, `kills`, `deaths`, `score`) for **45 seconds**.

---

## 5. Scaling Considerations

### Single-Node In-Memory Architecture (Default)
- `server.ts` stores rooms, disconnected rejoin caches, match timers (1 Hz), and Realm Zero creator worlds in memory (capped at 40 concurrent rooms × 12 players = 480 concurrent players per instance).
- Suitable for single-region deployments, indie launches, and squad play with sub-millisecond in-process broadcast latency.
- **Note**: Do **not** run multiple Node replicas behind a round-robin load balancer without sticky room routing or shared state, or players joining the same room code will land on different instances.

### Multi-Node Horizontal Scaling (Redis Pub/Sub + Sticky Routing)
When scaling beyond a single Node instance:
1. **Room Directory & Creator Worlds**: Persist room metadata (`room:<code> -> nodeId`, mode, player counts) in Redis and store published Realm Zero blueprints in PostgreSQL/Redis instead of an in-memory array.
2. **Cross-Node Broadcasts / Matchmaking**:
   - Either route all connections for a given `roomCode` to the owning shard via consistent hashing / sticky ingress (simplest, preserves single-writer match ticks and host migration authority), **or**
   - Use **Redis Pub/Sub** (e.g., `room:<code>` channels) for cross-node fan-out while designating one authoritative worker per room to run the 1 Hz match tick and combat/cure validation.
3. **Health Checks**: Point load balancer readiness probes to `GET /api/health` and drain connections gracefully during rolling deploys so host migration (`host:changed`) and `rejoinToken` recovery keep active matches intact.
