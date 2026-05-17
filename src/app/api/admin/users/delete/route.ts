import { deleteUser } from "@/lib/server/auth-store";
import { requireSession } from "@/lib/server/api-auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = requireSession(req);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") return Response.json({ error: "Admin only" }, { status: 403 });
  const { userId } = (await req.json()) as { userId?: string };
  try {
    deleteUser(String(userId || ""), session.username);
    return Response.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Cannot delete user";
    const status = message.includes("own account") ? 400 : 404;
    return Response.json({ error: message }, { status });
  }
}

