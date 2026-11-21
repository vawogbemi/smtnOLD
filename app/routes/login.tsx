import { Alert, Anchor, Button, Container, Divider, Stack, Text, Title } from "@mantine/core";
import { IconBrandGoogleFilled } from "@tabler/icons-react";
import { Form, Link, redirect } from "react-router";
import {
  getStaff,
  googleConfigured,
  safeReturnTo,
  signInDemo,
  startGoogleSignIn,
} from "~/lib/auth.server";
import { isDemo } from "~/lib/env.server";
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
  if (form.get("intent") === "demo") return signInDemo(request, returnTo);
  if (!googleConfigured()) return { error: "Google sign-in isn't set up yet. See the README." };
  return startGoogleSignIn(request, returnTo);
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const error = actionData?.error ?? loaderData.error;
  return (
    <Container size={420} py={{ base: 48, sm: 120 }}>
      <Stack gap="lg">
        <Link to="/" aria-label="SMTN Cargo home">
          <img src="/logo.png" alt="SMTN Cargo" width={88} height={88} />
        </Link>
        <div>
          <Title order={1} fz={32}>
            Staff sign in
          </Title>
          <Text className="muted" mt={6}>
            Use your SMTN Google account. Only accounts on the staff list can open the dashboard.
          </Text>
        </div>
        {error && (
          <Alert color="red" variant="light">
            {error}
          </Alert>
        )}
        <Form method="post">
          <input type="hidden" name="returnTo" value={loaderData.returnTo} />
          <Stack gap="sm">
            <Button
              type="submit"
              name="intent"
              value="google"
              size="md"
              variant="default"
              leftSection={<IconBrandGoogleFilled size={18} />}
              disabled={!loaderData.google}
            >
              Continue with Google
            </Button>
            {!loaderData.google && (
              <Text fz="sm" className="muted">
                Google sign-in needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET.
              </Text>
            )}
            {loaderData.demo && (
              <>
                <Divider label="Local development" labelPosition="center" my="xs" />
                <Button type="submit" name="intent" value="demo" size="md" color="amber.6" c="dark">
                  Open the demo dashboard
                </Button>
                <Text fz="xs" className="muted">
                  Sample data only. Emails are held in the outbox, never sent.
                </Text>
              </>
            )}
          </Stack>
        </Form>
        <Anchor component={Link} to="/" fz="sm" c="dimmed">
          Back to the website
        </Anchor>
      </Stack>
    </Container>
  );
}
