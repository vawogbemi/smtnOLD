import { cf } from "../context.server";
import { isDemo } from "../env.server";
import { d1Store } from "./d1.server";
import { seedDemo } from "./seed.server";
import type { DataStore } from "./store";

let seeded = false;

/**
 * The data store for this request. In local demo mode an empty database is
 * filled with sample data on first use.
 */
export async function getDb(request: Request): Promise<DataStore> {
  const store = d1Store(cf.env.DB);
  if (!seeded && isDemo(request)) {
    seeded = true;
    if (await store.isEmpty()) await seedDemo(cf.env.DB);
  }
  return store;
}

export function requireId(value: string | undefined) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Response("Not found", { status: 404 });
  }
  return id;
}
