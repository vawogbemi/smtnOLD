import { data, redirect } from "react-router";
import { commit, getSession, safeReturnTo } from "./auth.server";
import { cf } from "./context.server";
import { getDb } from "./data/index.server";
import { isDemo, isStaffEmail, settings } from "./env.server";
import { isEmail } from "./format";
import { sendEmail } from "./mail/send.server";
import { loginCode } from "./mail/templates";

// Staff sign in with a 6-digit code sent to their work email.
// - Only addresses on STAFF_EMAILS get a code; everyone sees the same reply.
// - Codes last 10 minutes, allow 5 guesses, and are stored only as a hash.
// - At most 5 codes per address per 15 minutes.

const CODE_TTL = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_CODES = 5;
const WINDOW = 15 * 60_000;

async function hash(email: string, code: string) {
  const data = new TextEncoder().encode(`${settings().sessionSecret}:${email}:${code}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sixDigits() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}

export type CodeResult =
  | { step: "code"; email: string; demoCode?: string; error?: string }
  | { step: "email"; error: string };

export async function requestCode(request: Request, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!isEmail(email)) return data<CodeResult>({ step: "email", error: "Enter your work email address." });

  const session = await getSession(request);
  session.set("pendingEmail", email);
  const headers = { "Set-Cookie": await commit(session) };
  const result: Extract<CodeResult, { step: "code" }> = { step: "code", email };

  if (isStaffEmail(email)) {
    const db = cf.env.DB;
    const now = Date.now();
    const recent = await db
      .prepare("SELECT COUNT(*) AS n FROM login_codes WHERE email = ? AND created_at > ?")
      .bind(email, now - WINDOW)
      .first<{ n: number }>();
    if ((recent?.n ?? 0) >= MAX_CODES) {
      return data<CodeResult>({ step: "code", email, error: "Too many codes requested. Wait 15 minutes and try again." }, { headers });
    }
    const code = sixDigits();
    await db
      .prepare("INSERT INTO login_codes (email, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(email, await hash(email, code), now, now + CODE_TTL)
      .run();
    const store = await getDb(request);
    await sendEmail(request, store, email, loginCode(code));
    // On localhost demo there is no inbox, so show the code on screen.
    if (isDemo(request)) result.demoCode = code;
  }
  return data<CodeResult>(result, { headers });
}

export async function verifyCode(request: Request, rawCode: string, returnTo: string) {
  const session = await getSession(request);
  const email = session.get("pendingEmail");
  if (!email) return { step: "email" as const, error: "Start again: enter your email." };

  const code = rawCode.replace(/\D/g, "");
  const db = cf.env.DB;
  const row = await db
    .prepare(
      `SELECT id, code_hash, expires_at, attempts FROM login_codes
       WHERE email = ? AND used = 0 ORDER BY id DESC LIMIT 1`,
    )
    .bind(email)
    .first<{ id: number; code_hash: string; expires_at: number; attempts: number }>();

  const fail = (error: string) => ({ step: "code" as const, email, error });
  if (!row || !isStaffEmail(email)) return fail("That code isn't right. Check the email or request a new one.");
  if (row.expires_at < Date.now()) return fail("That code expired. Request a new one.");
  if (row.attempts >= MAX_ATTEMPTS) return fail("Too many wrong tries. Request a new code.");

  if (code.length !== 6 || (await hash(email, code)) !== row.code_hash) {
    await db.prepare("UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?").bind(row.id).run();
    return fail("That code isn't right. Check the email or request a new one.");
  }

  await db.prepare("UPDATE login_codes SET used = 1 WHERE id = ?").bind(row.id).run();
  session.unset("pendingEmail");
  session.set("user", { email, name: email.split("@")[0], picture: "", demo: false });
  throw redirect(safeReturnTo(returnTo), { headers: { "Set-Cookie": await commit(session) } });
}
