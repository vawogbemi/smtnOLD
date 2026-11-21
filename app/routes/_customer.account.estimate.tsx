import { Anchor, Container, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";
import { QuoteCalculator } from "~/components/QuoteCalculator";
import { requireCustomer } from "~/lib/customer-auth.server";
import type { Route } from "./+types/_customer.account.estimate";

export const meta: Route.MetaFunction = () => [{ title: "Price estimate — SMTN Cargo" }];

export async function loader(args: Route.LoaderArgs) {
  await requireCustomer(args);
  return null;
}

export default function Estimate() {
  return (
    <Container size="sm" py={{ base: 28, sm: 56 }}>
      <Stack gap="lg">
        <div>
          <Title order={1} fz={{ base: 30, sm: 40 }}>
            Price estimate
          </Title>
          <Text className="muted" mt={4}>
            Air boxes are charged by actual or size weight, whichever is higher. We confirm the final price when we weigh at the counter.
          </Text>
        </div>
        <QuoteCalculator />
        <Text fz="sm" className="muted">
          Full price list on the <Anchor component={Link} to="/pricing">prices page</Anchor>.
        </Text>
      </Stack>
    </Container>
  );
}
