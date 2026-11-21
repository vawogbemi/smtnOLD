import { Anchor, Button, Text } from "@mantine/core";
import { Form, Link, redirect } from "react-router";
import { PublicPage } from "~/components/site";
import type { Route } from "./+types/tracking._index";

export const meta: Route.MetaFunction = () => [{ title: "Track an order — SMTN Cargo" }];

export function loader({ request }: Route.LoaderArgs) {
  const ref = new URL(request.url).searchParams.get("ref")?.replace(/\D/g, "");
  if (ref) throw redirect(`/tracking/${Number(ref)}`);
  return { missing: new URL(request.url).searchParams.get("missing") };
}

export default function TrackingSearch({ loaderData }: Route.ComponentProps) {
  const missing = loaderData.missing;
  return (
    <PublicPage>
      <div className="page page-narrow">
        <header className="page-head">
          <div className="page-kicker">Track</div>
          <h1 className="page-title">Where's my shipment?</h1>
          <p className="page-lead">Your reference number is in the email we sent when you dropped off, and on every box label.</p>
        </header>
        <div className="home-ticket">
          <div className="home-ticket-part">
            <h3>Reference number</h3>
            <Form method="get" className="home-track" role="search">
              <label htmlFor="ref" style={{ position: "absolute", left: -9999 }}>
                Reference number
              </label>
              <input
                id="ref"
                name="ref"
                inputMode="numeric"
                autoComplete="off"
                placeholder="e.g. 1417"
                required
                defaultValue={missing ?? ""}
                aria-invalid={missing ? true : undefined}
                aria-describedby={missing ? "ref-error" : undefined}
                autoFocus
              />
              <Button type="submit" size="md">
                Track
              </Button>
            </Form>
            {missing && (
              <Text id="ref-error" c="red" fz="sm" mt={10}>
                We have no order {missing}. Check the number and try again.
              </Text>
            )}
          </div>
        </div>
        <Text className="muted" fz="sm" mt="lg">
          Have an account? <Anchor component={Link} to="/account">See all your orders</Anchor>.
        </Text>
      </div>
    </PublicPage>
  );
}
