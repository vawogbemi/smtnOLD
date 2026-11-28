import { Button, Container, Stack, Text, Title } from "@mantine/core";
import { redirect } from "react-router";
import { isLocalRequest } from "~/lib/env.server";
import type { Route } from "./+types/local-only";

export function loader({ request }: Route.LoaderArgs) {
  if (!isLocalRequest(request)) throw redirect("/dashboard");
  return null;
}

export default function LocalOnly() {
  return (
    <Container size="sm" py={120}>
      <Stack gap="md" align="flex-start">
        <Text fw={900} fz="sm" c="orange.8" tt="uppercase" lts={1}>
          Local test only
        </Text>
        <Title order={1}>This computer can’t save cargo records.</Title>
        <Text c="dimmed" maw={520}>
          The local site uses a separate test database. Your reference or changes would not appear in the live system.
          To create or update real records, use the SMTN Cargo live dashboard.
        </Text>
        <Button component="a" href="https://www.smtncargo.com/dashboard" size="md" mt="sm">
          Open live dashboard
        </Button>
        <Button component="a" href="/dashboard" variant="subtle">
          Return to local test site
        </Button>
      </Stack>
    </Container>
  );
}
