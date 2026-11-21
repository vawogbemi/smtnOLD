import { Anchor, Badge, Button, Container, Group, Stack, Text, Title } from "@mantine/core";
import { IconChevronRight, IconClipboardList } from "@tabler/icons-react";
import { Link } from "react-router";
import { MethodIcon, PaidBadge } from "~/components/shipping";
import { requireCustomer } from "~/lib/customer-auth.server";
import { getDb } from "~/lib/data/index.server";
import { CITY, STATUSES, firstName, formatDate, referenceCode } from "~/lib/format";
import type { Route } from "./+types/_customer.account._index";

export const meta: Route.MetaFunction = () => [{ title: "My orders — SMTN Cargo" }];

export async function loader(args: Route.LoaderArgs) {
  const { account, app, userId } = await requireCustomer(args);
  const [dropoffs, orders] = await Promise.all([
    app.dropoffs(userId),
    account.customerId ? (await getDb(args.request)).ordersForCustomer(account.customerId) : Promise.resolve([]),
  ]);
  return {
    name: firstName(account.name),
    linked: account.customerId !== null,
    waiting: dropoffs.filter((d) => d.status === "waiting"),
    orders: orders.slice(0, 100).map((o) => ({
      id: o.id,
      createdAt: o.createdAt,
      description: o.description,
      receiver: o.receiver?.name ?? "",
      packages: o.packages,
      paid: o.paid,
      received: o.received,
      status: o.shipment?.status ?? 0,
      from: o.shipment?.from,
      to: o.shipment?.to,
      method: o.shipment?.method,
    })),
  };
}

export default function MyOrders({ loaderData }: Route.ComponentProps) {
  const { name, linked, waiting, orders } = loaderData;
  return (
    <Container size="md" py={{ base: 28, sm: 56 }}>
      <Stack gap={36}>
        <Group justify="space-between" align="flex-end" gap="md">
          <div>
            <Title order={1} fz={{ base: 30, sm: 40 }}>
              {name ? `Hi ${name}` : "Your orders"}
            </Title>
            <Text className="muted" mt={4}>
              Everything you've sent with SMTN, and drop-offs you've filled in.
            </Text>
          </div>
          <Button component={Link} to="/form" size="md" leftSection={<IconClipboardList size={18} />}>
            New drop-off form
          </Button>
        </Group>

        {waiting.length > 0 && (
          <section>
            <Title order={2} fz={20} mb="sm">
              Ready to drop off
            </Title>
            <div className="surface" style={{ overflow: "hidden" }}>
              {waiting.map((d) => (
                <Link key={d.code} to={`/account/dropoffs/${d.code}`} className="list-item">
                  <Group justify="space-between" wrap="nowrap">
                    <div style={{ minWidth: 0 }}>
                      <Group gap={8}>
                        <Text fw={900} className="wide num">
                          {d.code}
                        </Text>
                        <Badge color="blue" variant="light">
                          Show at the counter
                        </Badge>
                      </Group>
                      <Text fz="sm" className="muted" truncate>
                        To {d.receiver.name} in {CITY[d.to].name} · {d.description}
                      </Text>
                    </div>
                    <IconChevronRight size={18} />
                  </Group>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section>
          <Title order={2} fz={20} mb="sm">
            Orders
          </Title>
          {orders.length === 0 ? (
            <div className="surface" style={{ padding: 24 }}>
              <Text fw={700}>{linked ? "No orders yet." : "Your orders will show up here."}</Text>
              <Text className="muted" fz="sm" mt={4}>
                {linked
                  ? "Fill in a drop-off form and bring your boxes to the office."
                  : "After your first drop-off with this account, we link your order history. Have a reference number? "}
                {!linked && (
                  <Anchor component={Link} to="/tracking">
                    Track it here
                  </Anchor>
                )}
              </Text>
            </div>
          ) : (
            <div className="surface" style={{ overflow: "hidden" }}>
              {orders.map((o) => (
                <Link key={o.id} to={`/tracking/${o.id}`} className="list-item">
                  <Group justify="space-between" wrap="nowrap" gap="sm">
                    <div style={{ minWidth: 0 }}>
                      <Group gap={8} wrap="nowrap">
                        {o.method && <MethodIcon method={o.method} size={16} />}
                        <Text fw={900} className="wide num">
                          {referenceCode(o.id)}
                        </Text>
                        <Badge color={o.received ? "green" : "blue"} variant="light">
                          {o.received ? "Picked up" : STATUSES[o.status].label}
                        </Badge>
                        {!o.paid && <PaidBadge paid={false} />}
                      </Group>
                      <Text fz="sm" className="muted" truncate>
                        {o.receiver ? `To ${o.receiver}` : ""}
                        {o.to ? ` in ${CITY[o.to].name}` : ""} · {o.packages} package{o.packages === 1 ? "" : "s"} · {formatDate(o.createdAt)}
                      </Text>
                    </div>
                    <IconChevronRight size={18} />
                  </Group>
                </Link>
              ))}
            </div>
          )}
        </section>
      </Stack>
    </Container>
  );
}
