import { AsyncLocalStorage } from "node:async_hooks";

interface RequestScope {
  env: Env;
  ctx: ExecutionContext;
}

const storage = new AsyncLocalStorage<RequestScope>();

/** Called once per request by workers/app.ts. */
export function runWithEnv<T>(env: Env, ctx: ExecutionContext, fn: () => T): T {
  return storage.run({ env, ctx }, fn);
}

function scope() {
  const current = storage.getStore();
  if (!current) throw new Error("No Cloudflare request scope. Was runWithEnv called?");
  return current;
}

export const cf = {
  get env() {
    return scope().env;
  },
  /** Keep work running after the response is sent (emails, logging). */
  waitUntil(promise: Promise<unknown>) {
    scope().ctx.waitUntil(promise);
  },
};
