import { Alert, Anchor, Button, Container, Divider, PinInput, Stack, Text, TextInput, Title } from "@mantine/core";
import { IconBrandGoogleFilled } from "@tabler/icons-react";
import { useState } from "react";
import { Form, Link, redirect, useNavigation } from "react-router";
import { getStaff, googleConfigured, safeReturnTo, signInDemo, startGoogleSignIn } from "~/lib/auth.server";
import { isDemo } from "~/lib/env.server";
import { requestCode, verifyCode } from "~/lib/login-code.server";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = () => [
  { title: "Sign in — SMTN Cargo" },
  { name: "robots", content: "noindex, nofollow" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
  if (await getStaff(request)) throw redirect(returnTo);
  return {
    returnTo,
    error: url.searchParams.get("error"),
    google: googleConfigured(),
    demo: isDemo(request),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const returnTo = safeReturnTo(String(form.get("returnTo") ?? ""));
  switch (form.get("intent")) {
    case "send-code":
      return requestCode(request, String(form.get("email") ?? ""));
    case "verify-code":
      return verifyCode(request, String(form.get("code") ?? ""), returnTo);
    case "demo":
      return signInDemo(request, returnTo);
    case "google":
      if (!googleConfigured()) return { step: "email" as const, error: "Google sign-in isn't set up." };
      return startGoogleSignIn(request, returnTo);
  }
  return null;
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  const [code, setCode] = useState("");
  const step = actionData && "step" in actionData ? actionData : null;
  const onCodeStep = step?.step === "code";
  const error = step?.error ?? loaderData.error;

  return (
    <Container size={420} py={{ base: 48, sm: 120 }}>
      <Stack gap="lg">
        <Link to="/" aria-label="SMTN Cargo home">
          <img src="/logo.png" alt="SMTN Cargo" width={88} height={88} />
        </Link>
        <div>
          <Title order={1} fz={32}>
            {onCodeStep ? "Check your email" : "Sign in"}
          </Title>
          <Text className="muted" mt={6}>
            {onCodeStep
              ? `If ${step.email} is on the staff list, a 6-digit code is on its way. It expires in 10 minutes.`
              : "Enter your work email and we'll send you a sign-in code."}
          </Text>
        </div>

        {error && (
          <Alert color="red" variant="light">
            {error}
          </Alert>
        )}
        {onCodeStep && "demoCode" in step && step.demoCode && (
          <Alert color="amber" variant="light" title="Demo mode">
            No email is sent on this computer. Your code is <strong className="num">{step.demoCode}</strong>.
          </Alert>
        )}

        {onCodeStep ? (
          <Form method="post">
            <input type="hidden" name="intent" value="verify-code" />
            <input type="hidden" name="returnTo" value={loaderData.returnTo} />
            <input type="hidden" name="code" value={code} />
            <Stack gap="md">
              <PinInput
                length={6}
                type="number"
                oneTimeCode
                autoFocus
                size="lg"
                value={code}
                onChange={setCode}
                aria-label="Sign-in code"
              />
              <Button type="submit" size="md" loading={busy} disabled={code.length !== 6}>
                Sign in
              </Button>
              <Anchor component={Link} to={`/login?returnTo=${encodeURIComponent(loaderData.returnTo)}`} fz="sm" reloadDocument>
                Use a different email or send a new code
              </Anchor>
            </Stack>
          </Form>
        ) : (
          <Form method="post">
            <input type="hidden" name="intent" value="send-code" />
            <input type="hidden" name="returnTo" value={loaderData.returnTo} />
            <Stack gap="md">
              <TextInput name="email" type="email" label="Work email" autoComplete="email" required size="md" autoFocus />
              <Button type="submit" size="md" loading={busy}>
                Email me a code
              </Button>
            </Stack>
          </Form>
        )}

        {!onCodeStep && (loaderData.google || loaderData.demo) && (
          <Form method="post">
            <input type="hidden" name="returnTo" value={loaderData.returnTo} />
            <Stack gap="sm">
              <Divider label="or" labelPosition="center" />
              {loaderData.google && (
                <Button type="submit" name="intent" value="google" variant="default" size="md" leftSection={<IconBrandGoogleFilled size={18} />}>
                  Continue with Google
                </Button>
              )}
              {loaderData.demo && (
                <Button type="submit" name="intent" value="demo" size="md" color="amber.6" c="dark">
                  Open the demo dashboard
                </Button>
              )}
            </Stack>
          </Form>
        )}
      </Stack>
    </Container>
  );
}
