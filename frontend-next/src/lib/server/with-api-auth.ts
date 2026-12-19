import { AsyncLocalStorage } from "node:async_hooks";
import type { NextApiHandler, NextApiRequest, NextApiResponse } from "next";

/**
 * Requires a valid login for a Next API route. The caller's Bearer token is checked against
 * the backend (GET /auth/profile); valid tokens are cached briefly so AI-heavy routes do not
 * add a backend round trip per call. The verified Authorization header is kept for the
 * duration of the request so backend calls made by the route can forward it.
 */

type AuthContext = { authorization: string; userId: string };

const store = new AsyncLocalStorage<AuthContext>();
const cache = new Map<string, { userId: string; expiresAt: number }>();
const CACHE_MS = 60_000;

function backendBaseUrl(): string {
  return (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.API_URL ||
    "http://localhost:43817"
  ).replace(/\/$/, "");
}

async function verify(authorization: string): Promise<string | null> {
  const now = Date.now();
  const hit = cache.get(authorization);
  if (hit && hit.expiresAt > now) return hit.userId;

  try {
    const res = await fetch(`${backendBaseUrl()}/auth/profile`, {
      headers: { Authorization: authorization },
    });
    if (!res.ok) return null;
    const profile = (await res.json().catch(() => null)) as { id?: string } | null;
    const userId = profile?.id;
    if (!userId) return null;

    if (cache.size > 5_000) {
      for (const [k, v] of cache) if (v.expiresAt <= now) cache.delete(k);
    }
    cache.set(authorization, { userId, expiresAt: now + CACHE_MS });
    return userId;
  } catch {
    return null;
  }
}

export function withApiAuth(handler: NextApiHandler): NextApiHandler {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    const header = req.headers.authorization;
    const authorization = typeof header === "string" && /^Bearer\s+\S+/.test(header) ? header : null;
    const userId = authorization ? await verify(authorization) : null;
    if (!authorization || !userId) {
      return res.status(401).json({ success: false, error: "Please sign in to continue." });
    }
    return store.run({ authorization, userId }, () => handler(req, res));
  };
}

/** The verified caller of the current API request, if any. */
export function currentApiAuth(): AuthContext | undefined {
  return store.getStore();
}
