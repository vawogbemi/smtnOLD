import { createCookieSessionStorage, redirect } from "react-router";
import { cf } from "./context.server";
import { settings } from "./env.server";

// Staff sign in with one shared password (the STAFF_PASSWORD secret).
// - The password lives only in Cloudflare secrets, never in the code.
// - Guessing is throttled: 5 wrong tries per network per 15 minutes, and the
//   page locks for an hour after 30 wrong tries from anywhere.
// - Sessions remember a fingerprint of the password, so changing the secret
//   signs everyone out.

export interface StaffUser {
  name: string;
  /** Fingerprint of the password this session was opened with. */
  key: string;
}

interface SessionData {
  user: StaffUser;
}

const PER_IP_LIMIT = 5;
const PER_IP_WINDOW = 15 * 60_000;
const GLOBAL_LIMIT = 30;
const GLOBAL_WINDOW = 60 * 60_000;

function sessionStorage() {
  const secret = settings().sessionSecret;
  if (!secret) throw new Error("SESSION_SECRET is not set.");
  return createCookieSessionStorage<SessionData>({
    cookie: {
      name: "__smtn_session",
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      secrets: [secret],
      maxAge: 60 * 60 * 12,
    },
  });
}

async function fingerprint(password: string) {
  const data = new TextEncoder().encode(`${settings().sessionSecret}:staff:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** Constant-time comparison so response timing doesn't leak the password. */
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function getStaff(request: Request): Promise<StaffUser | null> {
  const { sessionSecret, staffPassword } = settings();
  if (!sessionSecret || !staffPassword) return null;
  const session = await sessionStorage().getSession(request.headers.get("Cookie"));
  const user = session.get("user");
  if (!user?.key) return null;
  return same(user.key, await fingerprint(staffPassword)) ? user : null;
}

/** Use in every staff loader and action. Redirects to sign in otherwise. */
export async function requireStaff(request: Request): Promise<StaffUser> {
  const user = await getStaff(request);
  if (user) return user;
  const url = new URL(request.url);
  throw redirect(`/login?returnTo=${encodeURIComponent(url.pathname + url.search)}`);
}

export function safeReturnTo(value: string | null | undefined) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

export async function signInWithPassword(request: Request, password: string, returnTo: string) {
  const { staffPassword } = settings();
  if (!staffPassword) return { error: "Sign-in isn't set up yet: STAFF_PASSWORD is missing." };

  const db = cf.env.DB;
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const now = Date.now();
  const counts = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND created_at > ?) AS mine,
         (SELECT COUNT(*) FROM login_attempts WHERE created_at > ?) AS everyone`,
    )
    .bind(ip, now - PER_IP_WINDOW, now - GLOBAL_WINDOW)
    .first<{ mine: number; everyone: number }>();

  if ((counts?.everyone ?? 0) >= GLOBAL_LIMIT) {
    return { error: "Sign-in is paused for an hour after too many wrong passwords." };
  }
  if ((counts?.mine ?? 0) >= PER_IP_LIMIT) {
    return { error: "Too many wrong passwords. Wait 15 minutes and try again." };
  }

  if (!same(password, staffPassword)) {
    await db.batch([
      db.prepare("INSERT INTO login_attempts (ip, created_at) VALUES (?, ?)").bind(ip, now),
      db.prepare("DELETE FROM login_attempts WHERE created_at < ?").bind(now - 24 * 60 * 60_000),
    ]);
    const left = PER_IP_LIMIT - (counts?.mine ?? 0) - 1;
    return {
      error:
        left > 0
          ? `That password isn't right. ${left} ${left === 1 ? "try" : "tries"} left.`
          : "Too many wrong passwords. Wait 15 minutes and try again.",
    };
  }

  const storage = sessionStorage();
  const session = await storage.getSession(request.headers.get("Cookie"));
  session.set("user", { name: "Staff", key: await fingerprint(staffPassword) });
  throw redirect(safeReturnTo(returnTo), {
    headers: { "Set-Cookie": await storage.commitSession(session) },
  });
}

export async function signOut(request: Request) {
  const storage = sessionStorage();
  const session = await storage.getSession(request.headers.get("Cookie"));
  return redirect("/", { headers: { "Set-Cookie": await storage.destroySession(session) } });
}
