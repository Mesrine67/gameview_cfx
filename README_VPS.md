# README_VPS.md

Migration guide (PuTTY / SSH) to replace old `fivem-watch` stack with the new app.

This guide covers:
- stopping old services
- backing up old folders
- deleting old folders
- uploading new project
- starting PM2 again

## 0) Target naming

Recommended final product name: **GameViewCFX**  
Recommended linux folder: `/opt/gameviewcfx`

You can keep old names, but this guide uses `gameviewcfx`.

---

## 1) Connect with PuTTY

Host:
- `80.244.14.114`
- user: your VPS user (example: `xxuzASQKb7`)

After login:

```bash
whoami
pwd
```

---

## 2) Stop old PM2 processes

```bash
pm2 list
pm2 stop fivem-watch-server || true
pm2 stop fivem-watch-web || true
```

If process names are different, stop them by id:

```bash
pm2 stop <id>
```

---

## 3) Backup old project

```bash
mkdir -p /opt/backups
tar -czf /opt/backups/fivem-watch-backup-$(date +%F-%H%M).tar.gz /opt/fivem-watch
ls -lah /opt/backups
```

---

## 4) Delete old folders (only after backup)

```bash
rm -rf /opt/fivem-watch/client
rm -rf /opt/fivem-watch/server
rm -rf /opt/fivem-watch/v2
```

If you want full clean + rename:

```bash
rm -rf /opt/gameviewcfx
mkdir -p /opt/gameviewcfx
```

---

## 5) Upload new project from Windows

PowerShell examples:

```powershell
scp -r "Z:\Cfx.re\resource\fivem-watch\v2" xxuzASQKb7@80.244.14.114:/opt/gameviewcfx/
scp -r "Z:\Cfx.re\resource\fivem-watch\fivem-watch" xxuzASQKb7@80.244.14.114:/opt/gameviewcfx/
```

After upload, expected:
- `/opt/gameviewcfx/v2`
- `/opt/gameviewcfx/fivem-watch`

---

## 6) Configure env (on VPS)

### v2 frontend + API route

Create `/opt/gameviewcfx/v2/.env.local`:

```env
NEXT_PUBLIC_BACKEND_URL=https://vps-793-25511.vps.hebergtonserv.com
RESOURCE_SOURCE_PATH=/opt/gameviewcfx/fivem-watch
```

If you have `rar` installed:

```env
RAR_BIN=/usr/bin/rar
```

---

## 7) Install and build v2

```bash
cd /opt/gameviewcfx/v2
npm install
npm run build
```

---

## 8) Start PM2 (new names)

```bash
pm2 start "npm run start -- -p 3000" --name gameviewcfx-web
pm2 save
pm2 startup
```

If you keep old process name:

```bash
pm2 restart fivem-watch-web --update-env || pm2 start "npm run start -- -p 3000" --name fivem-watch-web
```

---

## 9) Update flow (next deployments)

From Windows:

```powershell
scp -r "Z:\Cfx.re\resource\fivem-watch\v2" xxuzASQKb7@80.244.14.114:/opt/gameviewcfx/
scp -r "Z:\Cfx.re\resource\fivem-watch\fivem-watch" xxuzASQKb7@80.244.14.114:/opt/gameviewcfx/
```

On VPS:

```bash
cd /opt/gameviewcfx/v2
npm install
npm run build
pm2 restart gameviewcfx-web --update-env
```

---

## 10) Nginx reminder

Point your domain:
- `vps-793-25511.vps.hebergtonserv.com` -> `127.0.0.1:3000`

If exposing backend route handlers/websocket separately, keep websocket headers:
- `Upgrade $http_upgrade`
- `Connection "upgrade"`

---

## 11) Should backend be fully moved into Next.js?

Short answer: **yes, progressively**.

Current safe path:
1. keep old `server` alive while migrating critical endpoints/socket logic,
2. port auth/admin/console and socket rooms into `v2` Node runtime route handlers or a dedicated WS server in same repo,
3. switch `NEXT_PUBLIC_BACKEND_URL` to new endpoint,
4. remove old `/opt/fivem-watch/server` only after validation.

Do not delete old backend before parity checks in production.

