import { login } from "@/lib/server/auth-store";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { username, password } = (await req.json()) as { username?: string; password?: string };
  const result = login(String(username || ""), String(password || ""));
  if (!result) return Response.json({ success: false, error: "Invalid credentials" }, { status: 401 });
  return Response.json({ success: true, ...result });
}

