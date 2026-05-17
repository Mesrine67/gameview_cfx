import { requireSession } from "@/lib/server/api-auth";
import { getServerLogs } from "@/lib/server/log-store";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const session = requireSession(req);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") return Response.json({ error: "Admin only" }, { status: 403 });
  return Response.json({ logs: getServerLogs(400) });
}

