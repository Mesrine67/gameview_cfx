import { regenerateInvite } from "@/lib/server/auth-store";
import { requireSession } from "@/lib/server/api-auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = requireSession(req);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") return Response.json({ error: "Admin only" }, { status: 403 });
  const { userId } = (await req.json()) as { userId?: string };
  try {
    const invite = regenerateInvite(String(userId || ""), session.username);
    return Response.json({ ok: true, ...invite });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Cannot regenerate invite";
    return Response.json({ error: message }, { status: 404 });
  }
}

