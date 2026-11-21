import { Alert, Anchor, Button, Container, PasswordInput, Stack, Title } from "@mantine/core";
import { Form, Link, redirect, useNavigation } from "react-router";
import { getStaff, safeReturnTo, signInWithPassword } from "~/lib/auth.server";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = () => [
  { title: "Sign in — SMTN Cargo" },
  { name: "robots", content: "noindex, nofollow" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const returnTo = safeReturnTo(new URL(request.url).searchParams.get("returnTo"));
  if (await getStaff(request)) throw redirect(returnTo);
  return { returnTo };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  return signInWithPassword(
    request,
    String(form.get("password") ?? ""),
    safeReturnTo(String(form.get("returnTo") ?? "")),
  );
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <Container size={400} py={{ base: 48, sm: 120 }}>
      <Stack gap="lg">
        <Link to="/" aria-label="SMTN Cargo home">
          <img src="/logo.png" alt="SMTN Cargo" width={88} height={88} />
        </Link>
        <Title order={1} fz={32}>
          Sign in
        </Title>
        {actionData?.error && (
          <Alert color="red" variant="light">
            {actionData.error}
          </Alert>
        )}
        <Form method="post">
          <input type="hidden" name="returnTo" value={loaderData.returnTo} />
          <Stack gap="md">
            <PasswordInput
              name="password"
              label="Staff password"
              autoComplete="current-password"
              required
              autoFocus
              size="md"
            />
            <Button type="submit" size="md" loading={busy}>
              Sign in
            </Button>
          </Stack>
        </Form>
        <Anchor component={Link} to="/" fz="sm" c="dimmed">
          Back to the website
        </Anchor>
      </Stack>
    </Container>
  );
}
