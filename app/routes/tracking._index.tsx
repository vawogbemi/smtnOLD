import { Button, Container, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { Form, redirect } from "react-router";
import { PublicPage } from "~/components/site";
import type { Route } from "./+types/tracking._index";

export const meta: Route.MetaFunction = () => [{ title: "Track an order — SMTN Cargo" }];

export function loader({ request }: Route.LoaderArgs) {
  const ref = new URL(request.url).searchParams.get("ref")?.replace(/\D/g, "");
  if (ref) throw redirect(`/tracking/${Number(ref)}`);
  return { missing: new URL(request.url).searchParams.get("missing") };
}

export default function TrackingSearch({ loaderData }: Route.ComponentProps) {
  return (
    <PublicPage>
      <Container size="sm" py={{ base: 56, sm: 96 }}>
        <Stack gap="lg">
          <Title order={1} fz={{ base: 34, sm: 44 }}>
            Track an order
          </Title>
          <Text className="muted" fz="lg">
            Your reference number is in the email we sent when you dropped off, and on every box label.
          </Text>
          <Form method="get" role="search">
            <Group align="flex-end" gap="sm" wrap="nowrap">
              <TextInput
                name="ref"
                label="Reference number"
                size="lg"
                inputMode="numeric"
                autoComplete="off"
                required
                style={{ flex: 1 }}
                error={loaderData.missing ? `We have no order ${loaderData.missing}. Check the number and try again.` : undefined}
                defaultValue={loaderData.missing ?? ""}
              />
              <Button type="submit" size="lg">
                Track
              </Button>
            </Group>
          </Form>
        </Stack>
      </Container>
    </PublicPage>
  );
}
