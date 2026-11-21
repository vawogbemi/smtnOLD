import { cf } from "../context.server";
import { isDemo, settings } from "../env.server";
import type { DataStore } from "../data/store";
import type { Email } from "./templates";

/**
 * Sends through Cloudflare Email Service and records every message in the
 * email log (dashboard outbox). In local demo mode nothing leaves the
 * machine: messages are logged as "held".
 */
export async function sendEmail(
  request: Request,
  db: DataStore,
  to: string | string[],
  email: Email,
) {
  const recipients = [...new Set((Array.isArray(to) ? to : [to]).map((t) => t.trim()).filter(Boolean))];
  const { mailFrom } = settings();

  for (const recipient of recipients) {
    let status: "sent" | "held" | "failed" = "held";
    let error = "";
    if (!isDemo(request)) {
      try {
        await cf.env.EMAIL.send({
          from: parseAddress(mailFrom),
          to: recipient,
          subject: email.subject,
          html: email.html,
          text: email.text,
        });
        status = "sent";
      } catch (cause) {
        status = "failed";
        error = cause instanceof Error ? cause.message : String(cause);
        console.error(`email to ${recipient} failed: ${error}`);
      }
    }
    await db.logEmail({ to: recipient, ...email, status, error });
  }
  return recipients.length;
}

/** Sends after the response so pages stay fast. */
export function sendLater(
  request: Request,
  db: DataStore,
  to: string | string[],
  email: Email,
) {
  cf.waitUntil(
    sendEmail(request, db, to, email).catch((cause) => console.error("email batch failed", cause)),
  );
}

function parseAddress(value: string) {
  const match = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return match ? { name: match[1].trim(), email: match[2].trim() } : value.trim();
}
