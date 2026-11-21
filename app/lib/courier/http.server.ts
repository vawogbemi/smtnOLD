import { CourierError } from "./types";

/** JSON request to a courier API. Throws CourierError with the provider's own message on failure. */
export async function call<T>(
  provider: string,
  url: string,
  init: { method?: string; headers: Record<string, string>; body?: unknown },
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", accept: "application/json", ...init.headers },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    console.error(`${provider} request failed`, error);
    throw new CourierError(`Couldn't reach ${provider}. Try again in a minute.`);
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: fall through with the raw text.
  }
  if (!res.ok) {
    console.error(`${provider} ${res.status}`, text.slice(0, 2000));
    if (res.status === 401 || res.status === 403) throw new CourierError(`${provider} rejected the API key.`);
    throw new CourierError(errorText(json) || `${provider} said no (HTTP ${res.status}).`);
  }
  return json as T;
}

/** Pulls a readable message out of the many error shapes courier APIs return. */
export function errorText(json: unknown): string {
  if (!json) return "";
  if (typeof json === "string") return json;
  if (Array.isArray(json)) return json.map(errorText).filter(Boolean).join(" ");
  if (typeof json !== "object") return String(json);
  const o = json as Record<string, unknown>;
  // EasyPost: { error: { message, errors: [{ field, message }] } }
  if (o.error) return errorText(o.error);
  if (typeof o.message === "string") {
    const more = Array.isArray(o.errors) ? errorText(o.errors) : "";
    return more ? `${o.message} ${more}` : o.message;
  }
  if (typeof o.text === "string") return o.text;
  if (typeof o.detail === "string") return o.detail;
  // Shippo field errors: { address_to: { zip: ["…"] } }
  return Object.entries(o)
    .map(([k, v]) => {
      const inner = errorText(v);
      return inner ? `${k.replace(/_/g, " ")}: ${inner}` : "";
    })
    .filter(Boolean)
    .join("; ");
}
