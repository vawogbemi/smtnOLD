import { Anchor, Text } from "@mantine/core";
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
    <div className="cust-narrow">
      <h1 className="cust-h1">Prices</h1>
      <p className="cust-lead">
        Air boxes are charged by actual weight or size weight, whichever is higher. We confirm the price when we weigh at the counter.
      </p>
      <div style={{ marginTop: 24 }}>
        <QuoteCalculator />
      </div>
      <Text fz="sm" className="muted" mt="md">
        Full price list on the <Anchor component={Link} to="/pricing">prices page</Anchor>.
      </Text>
    </div>
  );
}
