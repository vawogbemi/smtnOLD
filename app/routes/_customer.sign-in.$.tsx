import { ClerkLoading, SignIn } from "@clerk/react-router";
import { Container, Loader, Stack, Text, Title } from "@mantine/core";
import type { Route } from "./+types/_customer.sign-in.$";

export const meta: Route.MetaFunction = () => [{ title: "Sign in — SMTN Cargo" }];

export default function SignInPage() {
  return (
    <Container size="sm" py={{ base: 32, sm: 64 }}>
      <Stack gap="xl" align="center">
        <Stack gap={6} ta="center" maw={440}>
          <Title order={1} fz={{ base: 30, sm: 38 }}>
            Your SMTN account
          </Title>
          <Text className="muted">
            Fill in your drop-off form before you come in, see every order you've sent, and keep your receivers saved.
          </Text>
        </Stack>
        <ClerkLoading>
          <Loader my={80} aria-label="Loading sign-in" />
        </ClerkLoading>
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" />
      </Stack>
    </Container>
  );
}
