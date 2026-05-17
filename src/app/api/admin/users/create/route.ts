import { createUser } from "@/lib/server/auth-store";
import { requireSession } from "@/lib/server/api-auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = requireSession(req);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") return Response.json({ error: "Admin only" }, { status: 403 });

  const { username, role } = (await req.json()) as { username?: string; role?: "admin" | "viewer" };
  if (role !== "admin" && role !== "viewer") return Response.json({ error: "Invalid role" }, { status: 400 });
  try {
    const data = createUser(String(username || ""), role, session.username);
    return Response.json({ ok: true, ...data });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Cannot create user";
    const status = message.includes("exists") ? 409 : 400;
    return Response.json({ error: message }, { status });
  }
}

