import { AuthenticateWithRedirectCallback } from "@clerk/react-router";
import { Loader, Stack, Text } from "@mantine/core";
import type { Route } from "./+types/_customer.sso-callback";

export const meta: Route.MetaFunction = () => [{ title: "Signing in — SMTN Cargo" }, { name: "robots", content: "noindex" }];

// Google and Apple send people back here; Clerk finishes the sign-in and moves on.
export default function SsoCallback() {
  return (
    <Stack align="center" py={96} gap="sm">
      <Loader />
      <Text className="muted">Signing you in…</Text>
      <AuthenticateWithRedirectCallback
        signInFallbackRedirectUrl="/account"
        signUpFallbackRedirectUrl="/account"
        continueSignUpUrl="/sign-in?finish=1"
      />
      <div id="clerk-captcha" />
    </Stack>
  );
}
