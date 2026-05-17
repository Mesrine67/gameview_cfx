import { listUsers } from "@/lib/server/auth-store";
import { requireSession } from "@/lib/server/api-auth";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const session = requireSession(req);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") return Response.json({ error: "Admin only" }, { status: 403 });
  return Response.json({ users: listUsers() });
}

