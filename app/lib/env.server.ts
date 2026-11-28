import { cf } from "./context.server";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Settings for the current request, from wrangler.jsonc vars and secrets. */
export function settings() {
  const env = cf.env;
  return {
    appUrl: (text(env.APP_URL) || "http://localhost:5173").replace(/\/$/, ""),
    mailFrom: text(env.MAIL_FROM) || "SMTN International <info@smtninternational.com>",
    opsEmail: text(env.OPS_EMAIL) || "info@smtninternational.com",
    staffPassword: text(env.STAFF_PASSWORD),
    sessionSecret: text(env.SESSION_SECRET),
    demo: text(env.DEMO) === "1",
  };
}

/**
 * Local-development features (sample data, held emails) need DEMO=1 *and* a localhost request, so a stray DEMO var in
 * production changes nothing.
 */
export function isLocalRequest(request: Request) {
  const host = new URL(request.url).hostname;
  return host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]";
}

export function isDemo(request: Request) {
  return settings().demo && isLocalRequest(request);
}
