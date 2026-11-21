import { cf } from "./context.server";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Settings for the current request, from wrangler.jsonc vars and secrets. */
export function settings() {
  const env = cf.env;
  return {
    appUrl: (text(env.APP_URL) || "http://localhost:5173").replace(/\/$/, ""),
    mailFrom: text(env.MAIL_FROM) || "SMTN International <info@smtninternational.com>",
    opsEmail: text(env.OPS_EMAIL) || "info@smtninternational.com",
    staffEmails: text(env.STAFF_EMAILS)
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
    googleClientId: text(env.GOOGLE_CLIENT_ID),
    googleClientSecret: text(env.GOOGLE_CLIENT_SECRET),
    sessionSecret: text(env.SESSION_SECRET),
    demo: text(env.DEMO) === "1",
  };
}

/**
 * Local-development features (sample data, held emails, sign-in code shown
 * on screen) need DEMO=1 *and* a localhost request, so a stray DEMO var in
 * production changes nothing.
 */
export function isDemo(request: Request) {
  if (!settings().demo) return false;
  const host = new URL(request.url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export function isStaffEmail(email: string | null | undefined) {
  if (!email) return false;
  const address = email.toLowerCase();
  return settings().staffEmails.some((entry) =>
    entry.startsWith("@") ? address.endsWith(entry) : address === entry,
  );
}
