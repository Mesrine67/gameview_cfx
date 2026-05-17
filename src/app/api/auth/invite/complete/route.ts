import { completeInvite } from "@/lib/server/auth-store";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { inviteToken, password } = (await req.json()) as { inviteToken?: string; password?: string };
  try {
    completeInvite(String(inviteToken || ""), String(password || ""));
    return Response.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Cannot complete invite";
    const status = message.includes("not found") ? 404 : 400;
    return Response.json({ error: message }, { status });
  }
}

