/**
 * Adds the signed-in user's token to every same-origin request to this app's own /api/*
 * routes, which require it. Requests to other origins are left untouched, and a request
 * that already carries an Authorization header keeps it.
 */
let installed = false;

export function installApiAuthFetch() {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const rawUrl =
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const url = new URL(rawUrl, window.location.href);
      const token = window.localStorage.getItem("authToken");

      if (token && url.origin === window.location.origin && url.pathname.startsWith("/api/")) {
        const headers = new Headers(
          init?.headers ?? (input instanceof Request ? input.headers : undefined),
        );
        if (!headers.has("Authorization")) {
          headers.set("Authorization", `Bearer ${token}`);
          return originalFetch(input, { ...init, headers });
        }
      }
    } catch {
      // Fall through to the unmodified request.
    }
    return originalFetch(input, init);
  };
}
