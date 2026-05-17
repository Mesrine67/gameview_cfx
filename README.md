# fivem-watch v2

Next.js 16 admin/watch panel for FiveM:
- live players by server
- live frame stream viewer
- admin users (create, delete, reset password, regenerate invite)
- console logs
- resource tab (generate/download `fxmanifest.lua` + `client.lua`)
- resource tab can also build a full package from `fivem-watch/fivem-watch` and download archive

## Stack

- Next.js 16 (App Router)
- shadcn/ui blocks (`dashboard-01`, `sidebar-07`)
- Socket.IO client

## Local development

```bash
cd v2
npm install
npm run dev
```

Frontend runs on `http://localhost:3000`.

Required backend URL is read from:
- `NEXT_PUBLIC_BACKEND_URL`
- default fallback: `http://127.0.0.1:3001`

## Resource packaging (from Web UI)

The `Resource` tab can:
- inject config into `public/watch-config.json`
- run `npm install` + `npm run build`
- create a runtime-only package (no `src`, no TS, no `node_modules`)
- archive and download package (`.rar` if `rar` binary exists, fallback `.zip`)

By default, the packer targets:
- Windows: `Z:\Cfx.re\resource\fivem-watch\fivem-watch`
- Linux: `/opt/fivem-watch/fivem-watch`

Override with env var in `v2` runtime:

```env
RESOURCE_SOURCE_PATH=/absolute/path/to/fivem-watch
RAR_BIN=/usr/bin/rar
```

If `RAR_BIN`/`rar` is unavailable, download will be `.zip`.

## Production build

```bash
npm run build
npm run start
```

---

## VPS migration guide (from Windows workstation)

The following assumes your VPS user is `xxuzASQKb7` and host is `80.244.14.114`.

### 1) Upload backend + client resources

```bash
scp -r "Z:\Cfx.re\resource\fivem-watch\server" xxuzASQKb7@80.244.14.114:/opt/fivem-watch/
scp -r "Z:\Cfx.re\resource\fivem-watch\client" xxuzASQKb7@80.244.14.114:/opt/fivem-watch/
scp -r "Z:\Cfx.re\resource\fivem-watch\v2" xxuzASQKb7@80.244.14.114:/opt/fivem-watch/
```

### 2) SSH to VPS and install deps

```bash
ssh xxuzASQKb7@80.244.14.114

cd /opt/fivem-watch/server
npm install

cd /opt/fivem-watch/v2
npm install
npm run build
```

### 3) Configure env

Backend: `/opt/fivem-watch/server/.env`

Minimum:
- `PORT=3001`
- `API_SECRET=...`
- `ADMIN_USERNAME=admin`
- `ADMIN_PASSWORD=...`
- `CORS_ORIGIN=https://your-front-domain,http://localhost:3000`
- `FRONTEND_URL=https://your-front-domain`

Frontend: `/opt/fivem-watch/v2/.env.local`

```env
NEXT_PUBLIC_BACKEND_URL=https://your-api-domain
RESOURCE_SOURCE_PATH=/opt/fivem-watch/fivem-watch
# optional
# RAR_BIN=/usr/bin/rar
```

### 4) PM2 processes

```bash
# backend
cd /opt/fivem-watch/server
pm2 start index.js --name fivem-watch-server

# frontend
cd /opt/fivem-watch/v2
pm2 start "npm run start -- -p 3000" --name fivem-watch-web

pm2 save
pm2 startup
```

For update after env change:

```bash
pm2 restart fivem-watch-server --update-env
pm2 restart fivem-watch-web --update-env
```

### 5) Typical update flow

```bash
# from workstation
scp -r "Z:\Cfx.re\resource\fivem-watch\server" xxuzASQKb7@80.244.14.114:/opt/fivem-watch/
scp -r "Z:\Cfx.re\resource\fivem-watch\client" xxuzASQKb7@80.244.14.114:/opt/fivem-watch/
scp -r "Z:\Cfx.re\resource\fivem-watch\v2" xxuzASQKb7@80.244.14.114:/opt/fivem-watch/

# on VPS
cd /opt/fivem-watch/server && npm install
cd /opt/fivem-watch/v2 && npm install && npm run build
pm2 restart fivem-watch-server --update-env
pm2 restart fivem-watch-web --update-env
```

### 6) Your current domain/IP

Current VPS values:
- Domain: `vps-793-25511.vps.hebergtonserv.com`
- IP: `80.244.14.114`

Recommended:
- frontend: `https://vps-793-25511.vps.hebergtonserv.com`
- backend API behind nginx on `/api` or dedicated subdomain

---

## Nginx reverse proxy (example)

- `app.your-domain.tld` -> `127.0.0.1:3000`
- `api.your-domain.tld` -> `127.0.0.1:3001`

For API (Socket.IO), keep websocket headers:
- `Upgrade $http_upgrade`
- `Connection "upgrade"`

---

## Runtime package content

Generated archive includes only:
- `fxmanifest.lua`
- `dist/`
- `web/dist/`
- `public/watch-config.json`
- optional resource `README.md`

You can edit `public/watch-config.json` directly on VPS after deployment.

---

## CI/CD

Workflows are included in:
- `.github/workflows/ci.yml` (lint + build on PR/push)
- `.github/workflows/deploy-vps.yml` (manual deploy over SSH)

Set GitHub Secrets before using deploy workflow:
- `VPS_HOST`
- `VPS_USER`
- `VPS_SSH_KEY`
- `VPS_PORT` (optional, default 22)
