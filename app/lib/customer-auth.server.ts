import { clerkClient, getAuth } from "@clerk/react-router/server";
import { redirect, type LoaderFunctionArgs } from "react-router";
import { cf } from "./context.server";
import { customerApp } from "./data/customer-app.server";
import { isDemo } from "./env.server";

// Customers sign in with Clerk (Google, Apple or email code, as turned on in the
// Clerk dashboard). Staff keep their own PIN sign-in; the two never mix.
// Keys: CLERK_PUBLISHABLE_KEY (var) and CLERK_SECRET_KEY (secret).

type Args = Pick<LoaderFunctionArgs, "request" | "context" | "params">;

/** Both keys set, and from the same Clerk instance (test with test, live with live). */
export function clerkConfigured() {
  const pk = process.env.CLERK_PUBLISHABLE_KEY ?? "";
  const sk = process.env.CLERK_SECRET_KEY ?? "";
  const mode = (key: string) => key.split("_")[1];
  return Boolean(pk && sk && mode(pk) === mode(sk));
}

/** Local preview: DEMO=1 on localhost and no working Clerk keys. Never on the live site. */
export function customerPreview(request: Request) {
  return !clerkConfigured() && isDemo(request);
}

export async function getCustomer(args: Args) {
  if (customerPreview(args.request)) {
    const app = customerApp(cf.env.DB);
    let account = await app.account("preview_customer");
    if (!account) {
      account = await app.ensureAccount("preview_customer", "ada@example.com");
      await app.updateProfile("preview_customer", { name: "Ada Okafor", phone: "+14165550123" });
      account = { ...account, name: "Ada Okafor", phone: "+14165550123" };
    }
    return { userId: "preview_customer", account, app };
  }
  if (!clerkConfigured()) return null;
  const { userId } = await getAuth(args as LoaderFunctionArgs);
  if (!userId) return null;
  const app = customerApp(cf.env.DB);
  let account = await app.account(userId);
  if (!account) {
    const user = await clerkClient(args as LoaderFunctionArgs).users.getUser(userId);
    account = await app.ensureAccount(userId, user.primaryEmailAddress?.emailAddress ?? "");
    const verified = user.primaryEmailAddress?.verification?.status === "verified";
    if (verified) {
      const linked = await app.linkByEmail(userId, account.email);
      if (linked) account = { ...account, customerId: linked };
    }
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
    if (name) {
      await app.updateProfile(userId, { name, phone: "" });
      account = { ...account, name };
    }
  }
  return { userId, account, app };
}

/** Use in every customer loader and action. Sends signed-out visitors to sign in. */
export async function requireCustomer(args: Args) {
  const customer = await getCustomer(args);
  if (customer) return customer;
  // Not set up yet: the sign-in page shows "coming soon".
  if (!clerkConfigured()) throw redirect("/sign-in");
  const url = new URL(args.request.url);
  throw redirect(`/sign-in?redirect_url=${encodeURIComponent(url.pathname + url.search)}`);
}
