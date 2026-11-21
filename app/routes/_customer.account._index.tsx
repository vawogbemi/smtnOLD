import { Anchor, Button, Group, Text } from "@mantine/core";
import { IconChevronRight, IconClipboardList } from "@tabler/icons-react";
import { Link } from "react-router";
import { MethodIcon } from "~/components/shipping";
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
  const active = orders.filter((o) => !o.received);
  const past = orders.filter((o) => o.received);

  return (
    <div className="cust-narrow">
      <section className="tag">
        <div className="tag-kicker">YYZ ⇄ LOS</div>
        <h1>{name ? `Hi ${name}.` : "Welcome."}</h1>
        <p>Fill in your drop-off form before you leave home. At the counter we just scan your code.</p>
        <Button component={Link} to="/form" size="lg" fullWidth className="tag-cta" leftSection={<IconClipboardList size={20} />}>
          Start a drop-off form
        </Button>
      </section>

      {waiting.length > 0 && (
        <section className="cust-section">
          <h2 className="cust-h2">Ready to drop off</h2>
          {waiting.map((d) => (
            <Link key={d.code} to={`/account/dropoffs/${d.code}`} className="stub">
              <div className="stub-code" aria-label={`Code ${d.code}`}>
                {d.code}
              </div>
              <div className="stub-body">
                <strong>To {d.receiver.name}</strong>
                <span>
                  {CITY[d.from].code} → {CITY[d.to].code} ·{" "}
                  {d.method === "air" ? `${d.boxes} box${d.boxes === 1 ? "" : "es"}` : `${d.small + d.large} barrel${d.small + d.large === 1 ? "" : "s"}`} · {d.description}
                </span>
                <Text fz="sm" fw={700} c="blue" mt={4}>
                  Show this at the counter
                </Text>
              </div>
              <div className="stub-go">
                <IconChevronRight size={20} />
              </div>
            </Link>
          ))}
        </section>
      )}

      <section className="cust-section">
        <h2 className="cust-h2">{active.length ? "On the way" : "Orders"}</h2>
        {orders.length === 0 ? (
          <div className="empty-card">
            <strong>{linked ? "No orders yet" : "Your orders will show up here"}</strong>
            <p>
              {linked
                ? "Fill in a drop-off form and bring your boxes to the office."
                : "We link your order history after your first drop-off with this account. "}
              {!linked && (
                <Anchor component={Link} to="/tracking">
                  Have a reference number? Track it.
                </Anchor>
              )}
            </p>
          </div>
        ) : (
          <>
            {active.map((o) => (
              <OrderCard key={o.id} order={o} />
            ))}
            {active.length === 0 && <Text className="muted">Nothing on the way right now.</Text>}
          </>
        )}
      </section>

      {past.length > 0 && (
        <section className="cust-section">
          <h2 className="cust-h2">Picked up</h2>
          {past.map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </section>
      )}
    </div>
  );
}

type OrderRow = Route.ComponentProps["loaderData"]["orders"][number];

function OrderCard({ order: o }: { order: OrderRow }) {
  const label = o.received ? "Picked up" : STATUSES[o.status].label;
  return (
    <Link to={`/tracking/${o.id}`} className="order-card">
      <div className="order-top">
        <Group gap={8} wrap="nowrap">
          {o.method && <MethodIcon method={o.method} size={18} />}
          <span className="order-ref num">{referenceCode(o.id)}</span>
          {!o.paid && !o.received && <span className="order-due">Balance due</span>}
        </Group>
        <span className="order-status" data-done={o.received || undefined}>
          {label}
        </span>
      </div>
      <div className="order-meta">
        {o.receiver ? `To ${o.receiver}` : "Order"}
        {o.to ? ` in ${CITY[o.to].name}` : ""} · {o.packages} package{o.packages === 1 ? "" : "s"} · {formatDate(o.createdAt)}
      </div>
      <div className="order-steps" data-done={o.received || undefined} aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} data-on={i <= o.status || undefined} />
        ))}
      </div>
    </Link>
  );
}
