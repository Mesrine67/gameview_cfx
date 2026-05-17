import { getServerLogs } from "@/lib/server/log-store";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({
    status: "ok",
    uptime: process.uptime(),
    logs: getServerLogs(5),
  });
}

