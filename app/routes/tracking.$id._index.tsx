import { Alert, Anchor, Button, Container, Group, Stack, Text, Title } from "@mantine/core";
import { IconTruckDelivery, IconTicket } from "@tabler/icons-react";
import { Link, redirect } from "react-router";
import { MethodIcon, ProgressRail } from "~/components/shipping";
import { PublicPage } from "~/components/site";
import { getDb } from "~/lib/data/index.server";
import { CITY, METHOD, STATUSES, formatDate, referenceCode } from "~/lib/format";
import type { Route } from "./+types/tracking.$id._index";

export const meta: Route.MetaFunction = ({ data }) => [
  { title: data ? `Order ${referenceCode(data.order.id)} — SMTN Cargo` : "Track an order — SMTN Cargo" },
  { name: "robots", content: "noindex" },
];

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = Number(params.id);
  const db = await getDb(request);
  const order = Number.isInteger(id) && id > 0 ? await db.tracking(id) : null;
  if (!order) throw redirect(`/tracking?missing=${encodeURIComponent(params.id)}`);
  return { order };
}

export default function TrackingPage({ loaderData }: Route.ComponentProps) {
  const { order } = loaderData;
  const step = STATUSES[order.status];
  const ready = order.status >= 4;

  return (
    <PublicPage>
      <Container size="md" py={{ base: 40, sm: 72 }}>
        <Stack gap={32}>
          <div className="label">
            <div className="label-band">
              <Group gap={8}>
                <MethodIcon method={order.method} />
                <span>{METHOD[order.method]}</span>
              </Group>
              <span className="wide">
                {CITY[order.from].code} → {CITY[order.to].code}
              </span>
            </div>
            <Group justify="space-between" align="flex-end" p={{ base: 18, sm: 24 }} gap="lg">
              <div>
                <Text fz="sm" className="muted" fw={600}>
                  Reference
                </Text>
                <div className="label-ref wide num">{referenceCode(order.id)}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <Title order={2} fz={{ base: 24, sm: 30 }}>
                  {order.received ? "Picked up" : step.label}
                </Title>
                <Text className="muted" fz="sm">
                  Updated {formatDate(order.lastUpdated, true)}
                </Text>
              </div>
            </Group>
            <div className="label-grid">
              <Fact label="Packages" value={packagesText(order)} />
              {order.method === "air" && <Fact label="Weight" value={`${order.totalWeight} kg`} />}
              <Fact label="For" value={order.receiverFirstName || "—"} />
              <Fact label="Payment" value={order.paid ? "Paid" : "Balance due"} />
            </div>
          </div>

          <ProgressRail status={order.status} to={order.to} />

          {ready && !order.received && (
            <Alert color="teal" variant="light" title={`Ready at our ${CITY[order.to].name} office`}>
              Open your pickup pass and show it at the counter.
            </Alert>
          )}

          <Group gap="sm">
            {order.status >= 3 && !order.received && (
              <Button component={Link} to="pickup" leftSection={<IconTicket size={18} />} size="md">
                Open pickup pass
              </Button>
            )}
            {!order.received && (
              <Button
                component={Link}
                to="delivery"
                variant={order.status >= 3 ? "default" : "light"}
                leftSection={<IconTruckDelivery size={18} />}
                size="md"
              >
                Request delivery
              </Button>
            )}
          </Group>

          <Text fz="sm" className="muted">
            Questions about this order? Call us with your reference number. <Anchor component={Link} to="/contact">Contact details</Anchor>
          </Text>
        </Stack>
      </Container>
    </PublicPage>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Text fz="xs" className="muted" fw={600}>
        {label}
      </Text>
      <Text fw={800} fz="lg" className="num">
        {value}
      </Text>
    </div>
  );
}

function packagesText(order: { method: string; packages: number; small: number; large: number }) {
  if (order.method === "ocean") {
    const parts = [order.small && `${order.small} small`, order.large && `${order.large} large`].filter(Boolean);
    return parts.length ? `${parts.join(", ")} barrel${order.packages === 1 ? "" : "s"}` : `${order.packages}`;
  }
  return `${order.packages} box${order.packages === 1 ? "" : "es"}`;
}
