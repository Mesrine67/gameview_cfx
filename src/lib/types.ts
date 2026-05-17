export type Role = "admin" | "viewer";

export interface AuthUser {
  username: string;
  role: Role;
}

export interface Player {
  id: number | string;
  name: string;
  ping: number;
  x: number;
  y: number;
  z: number;
  health?: number;
  armor?: number;
  serverId?: string;
  projectName?: string;
}

export interface ServerInfo {
  serverId: string;
  projectName: string;
  maxClients: number;
  playerCount: number;
  updatedAt: number;
}

export interface PlayersPayload {
  players: Player[];
  servers: ServerInfo[];
}

export interface LogEntry {
  ts: string;
  level: "debug" | "info" | "warn" | "error";
  source: string;
  message: string;
  meta?: unknown;
}
