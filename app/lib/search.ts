// Searching a shipment's orders by what staff actually type: a name (in any
// order, without accents, half-typed or misspelt), a phone number in any
// format (+234 803…, 0803…, 803-…), a reference (1426, 01426, #1426), a box
// ("box 12"), or words from the contents or the staff note.

export interface SearchableOrder {
  id: number;
  description: string;
  notes: string;
  sender: { name: string; phone: string; email: string } | null;
  receiver: { name: string; phone: string; email: string } | null;
}

export type MatchField =
  | "ref"
  | "sender"
  | "senderPhone"
  | "receiver"
  | "receiverPhone"
  | "contents"
  | "note"
  | "email"
  | "box";

export interface OrderMatch<T> {
  order: T;
  score: number;
  /** Where the query was found, so the list can say why a row matched. */
  fields: MatchField[];
}

export interface SearchResult<T> {
  matches: OrderMatch<T>[];
  /** True when nothing matched exactly and these are near misses (typos). */
  fuzzy: boolean;
  /** Set for "box 12"-style queries. */
  box: number | null;
}

/** Lower case, no accents, punctuation turned into spaces. */
export function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const digitsOf = (text: string) => text.replace(/\D/g, "");

const WEIGHT: Record<MatchField, number> = {
  ref: 1.5,
  box: 1.5,
  sender: 1.2,
  receiver: 1.2,
  senderPhone: 1.2,
  receiverPhone: 1.2,
  contents: 1,
  note: 0.8,
  email: 0.8,
};

type TextField = "sender" | "receiver" | "contents" | "note" | "email";

interface Prepared<T> {
  order: T;
  id: number;
  text: Record<TextField, { full: string; words: string[] }>;
  phones: { field: "senderPhone" | "receiverPhone"; digits: string }[];
}

function prepare<T extends SearchableOrder>(order: T): Prepared<T> {
  const text = (value: string) => {
    const full = fold(value);
    return { full, words: full ? full.split(" ") : [] };
  };
  return {
    order,
    id: order.id,
    text: {
      sender: text(order.sender?.name ?? ""),
      receiver: text(order.receiver?.name ?? ""),
      contents: text(order.description),
      note: text(order.notes),
      email: text(`${order.sender?.email ?? ""} ${order.receiver?.email ?? ""}`),
    },
    phones: [
      { field: "senderPhone" as const, digits: digitsOf(order.sender?.phone ?? "") },
      { field: "receiverPhone" as const, digits: digitsOf(order.receiver?.phone ?? "") },
    ].filter((p) => p.digits),
  };
}

/**
 * The ways a typed number can appear inside a stored +<country><number>:
 * as typed, without a 00 international prefix, or without a local trunk 0
 * (0803… is +234803…).
 */
function phoneNeedles(typed: string) {
  return [...new Set([typed, typed.replace(/^00/, ""), typed.replace(/^0+/, "")])].filter((n) => n.length >= 3);
}

type Hit = { score: number; field: MatchField };

function numberHits(p: Prepared<unknown>, typed: string): Hit[] {
  const hits: Hit[] = [];
  const asRef = typed.replace(/^0+/, "");
  if (asRef && Number(asRef) === p.id) hits.push({ score: 5, field: "ref" });
  else if (asRef.length >= 2 && String(p.id).startsWith(asRef)) hits.push({ score: 1.5, field: "ref" });
  const needles = phoneNeedles(typed);
  for (const phone of p.phones) {
    if (!needles.some((n) => phone.digits.includes(n))) continue;
    // A whole number typed (it ends where the stored one ends) beats a fragment.
    const whole = needles.some((n) => n.length >= 7 && phone.digits.endsWith(n));
    hits.push({ score: whole ? 4 : 2, field: phone.field });
  }
  return hits;
}

function wordHits(p: Prepared<unknown>, token: string, fuzzy: boolean): Hit[] {
  const hits: Hit[] = [];
  for (const field of Object.keys(p.text) as TextField[]) {
    const { full, words } = p.text[field];
    if (!full) continue;
    let score = 0;
    if (words.includes(token)) score = 3;
    else if (words.some((w) => w.startsWith(token))) score = 2;
    else if (token.length >= 2 && full.includes(token)) score = 1;
    else if (fuzzy && closeToAWord(token, words)) score = 0.5;
    if (score) hits.push({ score, field });
  }
  return hits;
}

/**
 * Typos: one slip in a short word, two in a long one. Half-typed words count.
 * Three-letter words ("ezz" for Eze) only match words of the same length, so
 * short fragments don't match half the list.
 */
function closeToAWord(token: string, words: string[]) {
  if (token.length < 3 || /^\d+$/.test(token)) return false;
  if (token.length === 3) return words.some((w) => w.length === 3 && editDistance(token, w) <= 1);
  const allowed = token.length >= 7 ? 2 : 1;
  return words.some((w) => {
    if (editDistance(token, w) <= allowed) return true;
    // Half-typed with a slip ("adeyme" for Adeyemi): compare with the word's start.
    return w.length > token.length && editDistance(token, w.slice(0, token.length)) <= allowed;
  });
}

/** Optimal string alignment distance: insertions, deletions, swaps of neighbours. */
export function editDistance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

function rank<T extends SearchableOrder>(scored: { p: Prepared<T>; hits: Hit[][] }[]): OrderMatch<T>[] {
  return scored
    .map(({ p, hits }) => ({
      order: p.order,
      // Each token counts once, by its best hit.
      score: hits.reduce((sum, h) => sum + Math.max(...h.map((x) => x.score * WEIGHT[x.field])), 0),
      fields: [...new Set(hits.flat().map((h) => h.field))],
    }))
    .sort((a, b) => b.score - a.score || a.order.id - b.order.id);
}

/**
 * Orders matching the query, best first. Every word of the query has to be
 * found somewhere in the order (name, phone, reference, contents, note,
 * email), so "ada laptop" finds Ada's order with a laptop in it.
 * `boxNumbers` lets "box 12" find the order that box belongs to.
 */
export function searchOrders<T extends SearchableOrder>(
  orders: T[],
  query: string,
  boxNumbers: Map<number, number[]> = new Map(),
): SearchResult<T> {
  const raw = query.trim();
  if (!raw) return { matches: orders.map((order) => ({ order, score: 0, fields: [] })), fuzzy: false, box: null };

  const box = raw.match(/^(?:box|bx|b)\s*#?\s*(\d{1,6})$/i);
  if (box) {
    const n = Number(box[1]);
    const matches = orders
      .filter((o) => boxNumbers.get(o.id)?.includes(n))
      .map((order) => ({ order, score: 5, fields: ["box" as const] }));
    return { matches, fuzzy: false, box: n };
  }

  const prepared = orders.map(prepare);

  // Only digits and phone punctuation: a phone number or a reference.
  if (/^[+#\d\s().-]+$/.test(raw) && /\d/.test(raw)) {
    const typed = digitsOf(raw);
    const scored = prepared.flatMap((p) => {
      const hits = numberHits(p, typed);
      return hits.length ? [{ p, hits: [hits] }] : [];
    });
    return { matches: rank(scored), fuzzy: false, box: null };
  }

  const tokens = fold(raw).split(" ").filter(Boolean);
  const run = (fuzzy: boolean) =>
    prepared.flatMap((p) => {
      const hits = tokens.map((t) => [...wordHits(p, t, fuzzy), ...(/^\d+$/.test(t) ? numberHits(p, t) : [])]);
      return hits.every((h) => h.length) ? [{ p, hits }] : [];
    });

  const exact = run(false);
  if (exact.length) return { matches: rank(exact), fuzzy: false, box: null };
  return { matches: rank(run(true)), fuzzy: true, box: null };
}

