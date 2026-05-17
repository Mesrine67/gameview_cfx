import { requireSession } from "@/lib/server/api-auth";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const session = requireSession(req);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ username: session.username, role: session.role });
}

