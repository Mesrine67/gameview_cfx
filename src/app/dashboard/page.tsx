"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { io, Socket } from "socket.io-client";
import { useRouter } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { BACKEND_URL, API } from "@/lib/config";
import { clearToken, getToken } from "@/lib/auth";
import type { AuthUser, LogEntry, Player, PlayersPayload } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type View = "home" | "watch" | "admin" | "console" | "resource";
type WatchMode = "players" | "map";

interface UserRow {
  id: string;
  username: string;
  role: "admin" | "viewer";
  createdAt: string;
  invitedBy: string | null;
}

function gameToMap(x: number, y: number) {
  const transforms = {
    band1: {
      longitude: { a: -3.03663255576895e-9, b: 0.0200175350440883, c: -97.211789757094 },
      latitude: {
        a: 6.23122700084464e-14,
        b: 4.20129073856139e-10,
        c: 2.33168021020044e-6,
        d: 0.0240131069198339,
        e: 14.1346597090657,
      },
    },
    band2: {
      longitude: { a: 2.04927570146569e-8, b: 0.0199382651698616, c: -97.2328189248356 },
      latitude: {
        a: -5.48114969721267e-14,
        b: -1.7644651413213e-10,
        c: -6.69398961485353e-7,
        d: 0.019446455419011,
        e: 11.948776738614,
      },
    },
    band3: {
      longitude: { a: 1.14491978248603e-8, b: 0.0199665146367798, c: -97.2865999889282 },
      latitude: {
        a: -7.50970630543969e-15,
        b: 2.42587620752238e-10,
        c: -3.39800162545523e-6,
        d: 0.02514652658967,
        e: 7.49474095495398,
      },
    },
    band4: {
      longitude: { a: -4.51344244634536e-8, b: 0.0200135106227036, c: -97.1355799536373 },
      latitude: {
        a: -2.33545837309061e-14,
        b: 6.7194107532233e-10,
        c: -7.73181068541832e-6,
        d: 0.0443322941450463,
        e: -23.9182574396233,
      },
    },
  };

  const t = y < -1000 ? transforms.band1 : y < 2000 ? transforms.band2 : y < 5000 ? transforms.band3 : transforms.band4;
  const lng = t.longitude.a * x ** 2 + t.longitude.b * x + t.longitude.c;
  const lat = t.latitude.a * y ** 4 + t.latitude.b * y ** 3 + t.latitude.c * y ** 2 + t.latitude.d * y + t.latitude.e;
  return { lon: lng, lat };
}

export default function DashboardPage(): React.JSX.Element {
  const router = useRouter();
  const [token] = useState<string | null>(() => getToken());
  const [me, setMe] = useState<AuthUser | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [servers, setServers] = useState<{ serverId: string; projectName: string; playerCount: number }[]>([]);
  const [selectedServerId, setSelectedServerId] = useState("all");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [view, setView] = useState<View>("home");
  const [watchMode, setWatchMode] = useState<WatchMode>("players");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [newUsername, setNewUsername] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "viewer">("viewer");
  const [inviteUrl, setInviteUrl] = useState("");
  const [activeStream, setActiveStream] = useState<{ serverId: string; playerId: string } | null>(null);
  const [streamImageUrl, setStreamImageUrl] = useState<string | null>(null);
  const [resourceServerUrl, setResourceServerUrl] = useState("https://vps-793-25511.vps.hebergtonserv.com");
  const [resourceApiSecret, setResourceApiSecret] = useState("");
  const [resourceServerId, setResourceServerId] = useState("qbox-main");
  const [resourceServerName, setResourceServerName] = useState("Qbox Main");
  const [resourceTelemetryInterval, setResourceTelemetryInterval] = useState(1000);
  const [resourceStreamFps, setResourceStreamFps] = useState(20);
  const [resourceStreamQuality, setResourceStreamQuality] = useState(0.9);
  const [resourceResolutionScale, setResourceResolutionScale] = useState(0.9);
  const [resourceCodec, setResourceCodec] = useState<"image/webp" | "image/jpeg">("image/webp");
  const [resourcePackaging, setResourcePackaging] = useState(false);
  const [resourceMessage, setResourceMessage] = useState<string | null>(null);
  const [consoleLevel, setConsoleLevel] = useState<"all" | LogEntry["level"]>("all");
  const [consoleSource, setConsoleSource] = useState("all");
  const [consoleQuery, setConsoleQuery] = useState("");
  const [consoleAutoScroll, setConsoleAutoScroll] = useState(true);
  const consoleRef = useRef<HTMLDivElement | null>(null);
  const [streamPos, setStreamPos] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; offsetX: number; offsetY: number }>({
    active: false,
    offsetX: 0,
    offsetY: 0,
  });

  useEffect(() => {
    if (!token) {
      router.replace("/login");
    }
  }, [router, token]);

  useEffect(() => {
    if (!token) return;
    fetch(API.me, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) {
          clearToken();
          router.replace("/login");
          return;
        }
        setMe(data);
      });

    const s = io(BACKEND_URL, { auth: { role: "admin", secret: token }, transports: ["websocket"] });
    socketRef.current = s;
    s.on("players_update", (payload: PlayersPayload) => {
      setPlayers(Array.isArray(payload?.players) ? payload.players : []);
      setServers(Array.isArray(payload?.servers) ? payload.servers : []);
    });
    s.on("console_bootstrap", (initial: LogEntry[]) => setLogs(Array.isArray(initial) ? initial : []));
    s.on("console_log", (entry: LogEntry) => setLogs((prev) => [...prev.slice(-599), entry]));
    s.on("player_frame_binary", (payload: { frame: ArrayBuffer | Uint8Array }) => {
      if (!payload?.frame) return;
      const bytes = payload.frame instanceof Uint8Array ? payload.frame : new Uint8Array(payload.frame);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const url = URL.createObjectURL(new Blob([copy], { type: "image/jpeg" }));
      setStreamImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    });
    s.on("auth_error", () => {
      clearToken();
      router.replace("/login");
    });
    return () => {
      s.disconnect();
      if (socketRef.current === s) socketRef.current = null;
    };
  }, [token, router]);

  const visiblePlayers = useMemo(() => {
    const base = selectedServerId === "all" ? players : players.filter((p) => String(p.serverId || "default") === selectedServerId);
    if (!query.trim()) return base;
    const q = query.toLowerCase();
    return base.filter((p) => p.name.toLowerCase().includes(q) || String(p.id).includes(q));
  }, [players, selectedServerId, query]);

  const mappedPlayers = useMemo(() => {
    return visiblePlayers.map((p) => {
      const { lon, lat } = gameToMap(Number(p.x || 0), Number(p.y || 0));
      return { ...p, lon, lat };
    });
  }, [visiblePlayers]);

  const mapBounds = useMemo(() => {
    if (!mappedPlayers.length) return null;
    const lats = mappedPlayers.map((p) => p.lat);
    const lons = mappedPlayers.map((p) => p.lon);
    return {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLon: Math.min(...lons),
      maxLon: Math.max(...lons),
    };
  }, [mappedPlayers]);

  const consoleSources = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.source).filter(Boolean)));
  }, [logs]);

  const visibleLogs = useMemo(() => {
    return logs.filter((l) => {
      if (consoleLevel !== "all" && l.level !== consoleLevel) return false;
      if (consoleSource !== "all" && l.source !== consoleSource) return false;
      if (selectedServerId !== "all") {
        const blob = `${l.message} ${JSON.stringify(l.meta ?? {})}`.toLowerCase();
        if (!blob.includes(selectedServerId.toLowerCase())) return false;
      }
      if (!consoleQuery.trim()) return true;
      const q = consoleQuery.toLowerCase();
      return (
        l.message.toLowerCase().includes(q) ||
        l.source.toLowerCase().includes(q) ||
        l.level.toLowerCase().includes(q)
      );
    });
  }, [logs, consoleLevel, consoleSource, consoleQuery, selectedServerId]);

  async function loadUsers() {
    if (!token) return;
    const res = await fetch(API.users, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const data = await res.json();
    setUsers(data.users || []);
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const res = await fetch(API.usersCreate, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ username: newUsername, role: newRole }),
    });
    const data = await res.json();
    if (!res.ok) return;
    setInviteUrl(data.inviteUrl || "");
    setNewUsername("");
    loadUsers();
  }

  async function userAction(url: string, userId: string) {
    if (!token) return;
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json().catch(() => ({}));
    if (data?.inviteUrl) setInviteUrl(data.inviteUrl);
    await loadUsers();
  }

  function startStream(serverId: string, playerId: number | string) {
    const socket = socketRef.current;
    if (!socket) return;
    const target = { serverId: String(serverId || "default"), playerId: String(playerId) };
    setActiveStream(target);
    socket.emit("start_stream", target);
  }

  function stopStream() {
    const socket = socketRef.current;
    if (!socket || !activeStream) return;
    socket.emit("stop_stream", activeStream);
    setActiveStream(null);
  }

  function logout() {
    clearToken();
    socketRef.current?.disconnect();
    router.replace("/login");
  }

  async function changeView(nextView: View) {
    setView(nextView);
    if (nextView === "admin" && me?.role === "admin") {
      await loadUsers();
    }
  }

  useEffect(() => {
    if (view !== "console" || !consoleAutoScroll || !consoleRef.current) return;
    consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
  }, [visibleLogs, view, consoleAutoScroll]);

  function onStreamDragStart(e: React.MouseEvent<HTMLDivElement>) {
    dragRef.current.active = true;
    dragRef.current.offsetX = e.clientX - streamPos.x;
    dragRef.current.offsetY = e.clientY - streamPos.y;
    window.addEventListener("mousemove", onStreamDragMove);
    window.addEventListener("mouseup", onStreamDragEnd);
  }

  function onStreamDragMove(e: MouseEvent) {
    if (!dragRef.current.active) return;
    setStreamPos({ x: e.clientX - dragRef.current.offsetX, y: e.clientY - dragRef.current.offsetY });
  }

  function onStreamDragEnd() {
    dragRef.current.active = false;
    window.removeEventListener("mousemove", onStreamDragMove);
    window.removeEventListener("mouseup", onStreamDragEnd);
  }

  return (
    <SidebarProvider
      style={{ "--sidebar-width": "calc(var(--spacing) * 72)", "--header-height": "calc(var(--spacing) * 12)" } as React.CSSProperties}
    >
      <AppSidebar
        me={me}
        view={view}
        onChangeView={changeView}
        onLogout={logout}
        servers={servers}
        selectedServerId={selectedServerId}
        onSelectServer={setSelectedServerId}
      />
      <SidebarInset>
        <div className="flex h-(--header-height) items-center border-b px-4 lg:px-6 font-medium">Dashboard</div>
        <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
          {view === "home" && (
            <>
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Servers</CardTitle>
                  </CardHeader>
                  <CardContent className="text-2xl font-semibold">{servers.length}</CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Players online</CardTitle>
                  </CardHeader>
                  <CardContent className="text-2xl font-semibold">{players.length}</CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Live streams</CardTitle>
                  </CardHeader>
                  <CardContent className="text-2xl font-semibold">{activeStream ? 1 : 0}</CardContent>
                </Card>
              </div>
              <Card>
                <CardHeader>
                  <CardTitle>Status</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  Use the sidebar to switch between Watch, Admin, Console, and Resource.
                </CardContent>
              </Card>
            </>
          )}

          {view === "watch" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search player..." className="max-w-sm" />
                <Tabs value={watchMode} onValueChange={(v) => setWatchMode(v as WatchMode)}>
                  <TabsList>
                    <TabsTrigger value="players">Players</TabsTrigger>
                    <TabsTrigger value="map">Map</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {watchMode === "players" ? (
                <div className="rounded-xl border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Server</TableHead>
                        <TableHead>ID</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Ping</TableHead>
                        <TableHead>Health</TableHead>
                        <TableHead>Armor</TableHead>
                        <TableHead>Stream</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visiblePlayers.map((p) => (
                        <TableRow key={`${p.serverId || "default"}:${p.id}`}>
                          <TableCell>{p.projectName || p.serverId || "default"}</TableCell>
                          <TableCell>{p.id}</TableCell>
                          <TableCell>{p.name}</TableCell>
                          <TableCell>{p.ping}</TableCell>
                          <TableCell>{p.health ?? "-"}</TableCell>
                          <TableCell>{p.armor ?? "-"}</TableCell>
                          <TableCell>
                            <Button size="sm" variant="outline" onClick={() => startStream(p.serverId || "default", p.id)}>
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="rounded-xl border p-3">
                  <div
                    className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border"
                    style={{
                      backgroundImage:
                        "linear-gradient(180deg, rgba(255,255,255,.03), rgba(255,255,255,0)), radial-gradient(circle at 40% 30%, rgba(34,197,94,.08), transparent 45%)",
                    }}
                  >
                    {!mapBounds ? (
                      <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">No players</div>
                    ) : (
                      mappedPlayers.map((p) => {
                        const lonSpan = Math.max(0.0001, mapBounds.maxLon - mapBounds.minLon);
                        const latSpan = Math.max(0.0001, mapBounds.maxLat - mapBounds.minLat);
                        const xPct = ((p.lon - mapBounds.minLon) / lonSpan) * 100;
                        const yPct = ((p.lat - mapBounds.minLat) / latSpan) * 100;
                        return (
                          <div
                            key={`dot-${p.serverId}-${p.id}`}
                            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,.75)]"
                            style={{ left: `${xPct}%`, top: `${100 - yPct}%` }}
                            title={`${p.name} (#${p.id})`}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              )}

            </div>
          )}

          {view === "admin" && (
            <div className="space-y-4">
              {me?.role !== "admin" ? (
                <p className="text-sm text-muted-foreground">Admin only.</p>
              ) : (
                <>
                  <form onSubmit={createUser} className="flex flex-wrap items-center gap-2">
                    <Input value={newUsername} onChange={(e) => setNewUsername(e.target.value)} placeholder="username" className="w-full md:w-64" required />
                    <select
                      className="h-9 rounded-md border bg-transparent px-3 text-sm"
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as "admin" | "viewer")}
                    >
                      <option value="viewer">viewer</option>
                      <option value="admin">admin</option>
                    </select>
                    <Button type="submit">Create user</Button>
                  </form>
                  {inviteUrl && <p className="text-sm break-all">Invite URL: {inviteUrl}</p>}
                  <div className="rounded-xl border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Username</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead>Invited By</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {users.map((u) => (
                          <TableRow key={u.id}>
                            <TableCell>{u.username}</TableCell>
                            <TableCell>{u.role}</TableCell>
                            <TableCell>{new Date(u.createdAt).toLocaleString()}</TableCell>
                            <TableCell>{u.invitedBy || "-"}</TableCell>
                            <TableCell className="space-x-2">
                              <Button variant="outline" size="sm" onClick={() => userAction(API.usersRegenerateInvite, u.id)}>
                                Regen invite
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => userAction(API.usersResetPassword, u.id)}>
                                Reset password
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                disabled={u.username === me.username}
                                onClick={() => userAction(API.usersDelete, u.id)}
                              >
                                Delete
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </div>
          )}

          {view === "console" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="h-9 rounded-md border bg-transparent px-3 text-sm"
                  value={consoleLevel}
                  onChange={(e) => setConsoleLevel(e.target.value as "all" | LogEntry["level"])}
                >
                  <option value="all">All levels</option>
                  <option value="debug">debug</option>
                  <option value="info">info</option>
                  <option value="warn">warn</option>
                  <option value="error">error</option>
                </select>
                <select
                  className="h-9 rounded-md border bg-transparent px-3 text-sm"
                  value={consoleSource}
                  onChange={(e) => setConsoleSource(e.target.value)}
                >
                  <option value="all">All sources</option>
                  {consoleSources.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  className="h-9 rounded-md border bg-transparent px-3 text-sm"
                  value={selectedServerId}
                  onChange={(e) => setSelectedServerId(e.target.value)}
                >
                  <option value="all">All servers</option>
                  {servers.map((s) => (
                    <option key={s.serverId} value={s.serverId}>
                      {s.projectName || s.serverId}
                    </option>
                  ))}
                </select>
                <Input
                  className="w-full md:max-w-sm"
                  placeholder="Search logs..."
                  value={consoleQuery}
                  onChange={(e) => setConsoleQuery(e.target.value)}
                />
                <Button variant={consoleAutoScroll ? "default" : "outline"} size="sm" onClick={() => setConsoleAutoScroll((v) => !v)}>
                  Auto-scroll {consoleAutoScroll ? "on" : "off"}
                </Button>
              </div>
              <div ref={consoleRef} className="rounded-xl border bg-black text-zinc-100 p-3 h-[calc(100vh-260px)] overflow-auto font-mono text-xs space-y-1">
                {visibleLogs.map((log, i) => (
                  <div key={`${log.ts}-${i}`}>
                    [{new Date(log.ts).toLocaleTimeString()}] [{log.level}] [{log.source}] {log.message}
                  </div>
                ))}
              </div>
            </div>
          )}

          {view === "resource" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Resource Config</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Input value={resourceServerUrl} onChange={(e) => setResourceServerUrl(e.target.value)} placeholder="Backend URL (ex: https://vps-793-25511.vps.hebergtonserv.com)" />
                  <Input value={resourceApiSecret} onChange={(e) => setResourceApiSecret(e.target.value)} placeholder="API_SECRET from server/.env" />
                  <Input value={resourceServerId} onChange={(e) => setResourceServerId(e.target.value)} placeholder="Server ID (ex: default)" />
                  <Input value={resourceServerName} onChange={(e) => setResourceServerName(e.target.value)} placeholder="Server name (ex: Qbox Main)" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Input
                      type="number"
                      value={resourceTelemetryInterval}
                      onChange={(e) => setResourceTelemetryInterval(Number(e.target.value || 1000))}
                      placeholder="Telemetry interval (ms)"
                    />
                    <Input
                      type="number"
                      value={resourceStreamFps}
                      onChange={(e) => setResourceStreamFps(Number(e.target.value || 20))}
                      placeholder="Stream FPS"
                    />
                    <Input
                      type="number"
                      step="0.05"
                      min="0.1"
                      max="1"
                      value={resourceStreamQuality}
                      onChange={(e) => setResourceStreamQuality(Number(e.target.value || 0.9))}
                      placeholder="Stream quality (0-1)"
                    />
                    <Input
                      type="number"
                      step="0.05"
                      min="0.1"
                      max="1"
                      value={resourceResolutionScale}
                      onChange={(e) => setResourceResolutionScale(Number(e.target.value || 0.9))}
                      placeholder="Resolution scale (0-1)"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      className="h-9 rounded-md border bg-transparent px-3 text-sm"
                      value={resourceCodec}
                      onChange={(e) => setResourceCodec(e.target.value as "image/webp" | "image/jpeg")}
                    >
                      <option value="image/webp">image/webp</option>
                      <option value="image/jpeg">image/jpeg</option>
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setResourceServerUrl("https://vps-793-25511.vps.hebergtonserv.com")}
                    >
                      Use VPS Domain
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setResourceServerUrl("http://80.244.14.114:3001")}
                    >
                      Use VPS IP:3001
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={resourcePackaging}
                      onClick={async () => {
                        setResourceMessage(null);
                        if (!resourceServerUrl || !resourceApiSecret || !resourceServerId || !resourceServerName) {
                          setResourceMessage("Fill all resource fields first.");
                          return;
                        }
                        setResourcePackaging(true);
                        try {
                          const res = await fetch("/api/resource/package", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              backendUrl: resourceServerUrl,
                              apiSecret: resourceApiSecret,
                              serverId: resourceServerId,
                              serverName: resourceServerName,
                              telemetryInterval: resourceTelemetryInterval,
                              streamFps: resourceStreamFps,
                              streamQuality: resourceStreamQuality,
                              streamResolutionScale: resourceResolutionScale,
                              streamCodec: resourceCodec,
                            }),
                          });
                          if (!res.ok) {
                            const data = await res.json().catch(() => ({}));
                            throw new Error(data?.error || "Packaging failed");
                          }
                          const blob = await res.blob();
                          const contentDisposition = res.headers.get("Content-Disposition") || "";
                          const match = /filename="([^"]+)"/.exec(contentDisposition);
                          const filename = match?.[1] || `fivem-watch-resource-${resourceServerId}.zip`;
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = filename;
                          a.click();
                          URL.revokeObjectURL(url);
                          setResourceMessage(`Package ready: ${filename}`);
                        } catch (e) {
                          setResourceMessage(e instanceof Error ? e.message : "Packaging failed");
                        } finally {
                          setResourcePackaging(false);
                        }
                      }}
                    >
                      {resourcePackaging ? "Building package..." : "Build & Download Resource"}
                    </Button>
                  </div>
                  {resourceMessage && <p className="text-sm text-muted-foreground">{resourceMessage}</p>}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Install Notes</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  <p>1. Use <strong>Build &amp; Download Resource</strong> for a ready-to-run package.</p>
                  <p>2. Upload extracted folder to your server resources.</p>
                  <p>3. Edit <code>public/watch-config.json</code> anytime (no rebuild needed).</p>
                  <p>4. Add <code>ensure fivem-watch</code> in <code>server.cfg</code>.</p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
              {view === "watch" && activeStream && (
          <div
            className="fixed z-40 w-[calc(100vw-1rem)] md:w-[420px] max-w-[420px] rounded-xl border bg-card shadow-2xl p-3 space-y-3"
            style={{
              left: streamPos.x ? `${streamPos.x}px` : undefined,
              top: streamPos.y ? `${streamPos.y}px` : undefined,
              right: streamPos.x ? undefined : "1rem",
              bottom: streamPos.y ? undefined : "1rem",
            }}
          >
            <div className="flex items-center justify-between cursor-move select-none" onMouseDown={onStreamDragStart}>
              <h3 className="text-sm font-medium">Live stream</h3>
              <Button variant="outline" size="sm" onClick={stopStream}>
                Stop
              </Button>
            </div>
            <div className="text-xs text-muted-foreground">
              {`Watching ${activeStream.serverId}:${activeStream.playerId}`}
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-lg border bg-black">
              {streamImageUrl ? (
                <Image src={streamImageUrl} alt="Live player frame" className="h-full w-full object-contain" width={640} height={360} unoptimized />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-zinc-400">No frame</div>
              )}
            </div>
          </div>
        )}
      </SidebarInset>
    </SidebarProvider>
  );
}
