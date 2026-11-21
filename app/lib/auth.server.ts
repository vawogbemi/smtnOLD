import { createCookieSessionStorage, redirect } from "react-router";
import { isDemo, isStaffEmail, settings } from "./env.server";

// Staff sign in with Google. The session is a signed, HTTP-only cookie; the
// staff list (STAFF_EMAILS) is checked on every request, so removing someone
// from it locks them out immediately.

export interface StaffUser {
  email: string;
  name: string;
  picture: string;
  demo: boolean;
}

interface SessionData {
  user: StaffUser;
  oauthState: string;
  oauthVerifier: string;
  returnTo: string;
  pendingEmail: string;
}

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

export async function getSession(request: Request) {
  return sessionStorage().getSession(request.headers.get("Cookie"));
}

export async function commit(session: Awaited<ReturnType<typeof getSession>>) {
  return sessionStorage().commitSession(session);
}

export async function getStaff(request: Request): Promise<StaffUser | null> {
  if (!settings().sessionSecret) return null;
  const user = (await getSession(request)).get("user");
  if (!user) return null;
  if (user.demo) return isDemo(request) ? user : null;
  return isStaffEmail(user.email) ? user : null;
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

// ------------------------------------------------------------- Google OAuth

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

function callbackUrl(request: Request) {
  return `${new URL(request.url).origin}/auth/callback`;
}

export function googleConfigured() {
  const s = settings();
  return Boolean(s.googleClientId && s.googleClientSecret && s.sessionSecret);
}

export async function startGoogleSignIn(request: Request, returnTo: string) {
  const s = settings();
  const state = randomToken();
  const verifier = randomToken();
  const challenge = base64url(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );

  const session = await getSession(request);
  session.set("oauthState", state);
  session.set("oauthVerifier", verifier);
  session.set("returnTo", safeReturnTo(returnTo));

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: s.googleClientId,
    redirect_uri: callbackUrl(request),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();

  return redirect(url.toString(), { headers: { "Set-Cookie": await commit(session) } });
}

export class SignInError extends Error {}

export async function finishGoogleSignIn(request: Request) {
  const s = settings();
  const url = new URL(request.url);
  const session = await getSession(request);
  const expectedState = session.get("oauthState");
  const verifier = session.get("oauthVerifier");
  const returnTo = safeReturnTo(session.get("returnTo"));
  session.unset("oauthState");
  session.unset("oauthVerifier");
  session.unset("returnTo");

  if (url.searchParams.get("error")) throw new SignInError("Google sign-in was cancelled.");
  const code = url.searchParams.get("code");
  if (!code || !expectedState || url.searchParams.get("state") !== expectedState || !verifier) {
    throw new SignInError("That sign-in link expired. Start again.");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: s.googleClientId,
      client_secret: s.googleClientSecret,
      redirect_uri: callbackUrl(request),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (!response.ok) throw new SignInError("Google did not accept the sign-in. Start again.");
  const { access_token: accessToken } = (await response.json()) as { access_token?: string };

  // Ask Google who this is over TLS rather than decoding the id_token locally.
  const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!profileResponse.ok) throw new SignInError("Could not read your Google profile.");
  const profile = (await profileResponse.json()) as {
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (!profile.email || !profile.email_verified) {
    throw new SignInError("That Google account has no verified email.");
  }
  if (!isStaffEmail(profile.email)) {
    throw new SignInError(`${profile.email} is not on the staff list. Ask an admin to add it.`);
  }

  session.set("user", {
    email: profile.email,
    name: profile.name ?? profile.email,
    picture: profile.picture ?? "",
    demo: false,
  });
  return redirect(returnTo, { headers: { "Set-Cookie": await commit(session) } });
}

export async function signInDemo(request: Request, returnTo: string) {
  if (!isDemo(request)) throw new Response("Not found", { status: 404 });
  const session = await getSession(request);
  session.set("user", {
    email: "demo@localhost",
    name: "Demo staff",
    picture: "",
    demo: true,
  });
  return redirect(safeReturnTo(returnTo), { headers: { "Set-Cookie": await commit(session) } });
}

export async function signOut(request: Request) {
  const session = await getSession(request);
  return redirect("/", {
    headers: { "Set-Cookie": await sessionStorage().destroySession(session) },
  });
}
