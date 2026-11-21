import { ClerkLoading, SignUp } from "@clerk/react-router";
import { Container, Loader, Stack, Text, Title } from "@mantine/core";
import type { Route } from "./+types/_customer.sign-up.$";

export const meta: Route.MetaFunction = () => [{ title: "Create your account — SMTN Cargo" }];

export default function SignUpPage() {
  return (
    <Container size="sm" py={{ base: 32, sm: 64 }}>
      <Stack gap="xl" align="center">
        <Stack gap={6} ta="center" maw={440}>
          <Title order={1} fz={{ base: 30, sm: 38 }}>
            Create your account
          </Title>
          <Text className="muted">It takes a minute. Next time you drop off, the counter just scans your code.</Text>
        </Stack>
        <ClerkLoading>
          <Loader my={80} aria-label="Loading sign-in" />
        </ClerkLoading>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
      </Stack>
    </Container>
  );
}
