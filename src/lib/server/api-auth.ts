import { getSession } from "./auth-store";

export function getBearerToken(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  return auth.slice(7).trim();
}

export function requireSession(req: Request) {
  const token = getBearerToken(req);
  const session = getSession(token);
  if (!session) return null;
  return session;
}

