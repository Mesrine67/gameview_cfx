export interface ServerLogEntry {
  ts: string;
  level: "debug" | "info" | "warn" | "error";
  source: string;
  message: string;
  meta?: unknown;
}

const LOG_LIMIT = 1200;
const logs: ServerLogEntry[] = [];

export function addServerLog(entry: Omit<ServerLogEntry, "ts">) {
  logs.push({ ts: new Date().toISOString(), ...entry });
  if (logs.length > LOG_LIMIT) logs.shift();
}

export function getServerLogs(limit = 400) {
  return logs.slice(-Math.max(1, limit));
}

