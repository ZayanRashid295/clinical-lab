import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from "@nestjs/common";

const WINDOW_MS = 15 * 60 * 1000;
// Generous: if extra proxies hide client IPs, many users can share one address.
const MAX_PER_IP = 300;
const MAX_PER_EMAIL = 10;

/**
 * In-memory limiter for the login and register endpoints, to slow down password guessing.
 * Counts every attempt (successful or not) per client IP and per email within a 15-minute
 * window. Relies on `trust proxy` so req.ip is the real client address behind nginx.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  private static readonly hits = new Map<string, { count: number; resetAt: number }>();

  private static hit(key: string, now: number): number {
    const entry = LoginRateLimitGuard.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      LoginRateLimitGuard.hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
      return 1;
    }
    entry.count += 1;
    return entry.count;
  }

  /** Clear an email's counter after a successful login, so only failures accumulate. */
  static clearEmail(route: string, email: string) {
    LoginRateLimitGuard.hits.delete(`${route}|email|${email.trim().toLowerCase()}`);
  }

  /** Count one attempt for a signed-in user, e.g. guessing the current password. */
  static countAttempt(route: string, userId: string) {
    const key = `${route}|email|${userId.trim().toLowerCase()}`;
    if (LoginRateLimitGuard.hit(key, Date.now()) > MAX_PER_EMAIL) {
      LoginRateLimitGuard.refuse();
    }
  }

  /** False once `key` was used more than `max` times within the window. */
  static allow(route: string, key: string, max: number): boolean {
    return LoginRateLimitGuard.hit(`${route}|limit|${key.trim().toLowerCase()}`, Date.now()) <= max;
  }

  private static refuse(): never {
    throw new HttpException(
      "Too many attempts. Please wait 15 minutes and try again.",
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private static sweep(now: number) {
    if (LoginRateLimitGuard.hits.size < 10_000) return;
    for (const [key, entry] of LoginRateLimitGuard.hits) {
      if (entry.resetAt <= now) LoginRateLimitGuard.hits.delete(key);
    }
  }

  static routeKey(req: any): string {
    return String(req.route?.path ?? req.path ?? "auth");
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const now = Date.now();
    LoginRateLimitGuard.sweep(now);

    const route = LoginRateLimitGuard.routeKey(req);
    const ip = String(req.ip ?? req.socket?.remoteAddress ?? "unknown");
    const email = String(req.body?.email ?? "").trim().toLowerCase();

    const ipCount = LoginRateLimitGuard.hit(`${route}|ip|${ip}`, now);
    const emailCount = email ? LoginRateLimitGuard.hit(`${route}|email|${email}`, now) : 0;

    if (ipCount > MAX_PER_IP || emailCount > MAX_PER_EMAIL) {
      LoginRateLimitGuard.refuse();
    }
    return true;
  }
}
