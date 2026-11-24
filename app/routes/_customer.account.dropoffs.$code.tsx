import { Anchor, Button, Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconArrowLeft, IconClockHour4, IconMapPin } from "@tabler/icons-react";
import { Link, redirect, useFetcher, useSearchParams } from "react-router";
import { HOURS, OFFICES } from "~/components/site";
import { boxLine, totalCharged } from "~/lib/boxes";
import { requireCustomer } from "~/lib/customer-auth.server";
import { getDb } from "~/lib/data/index.server";
import { CITY, formatDate, referenceCode } from "~/lib/format";
import { formatMoney, quoteAir, quoteOcean, shippingCurrency } from "~/lib/pricing";
import type { Route } from "./+types/_customer.account.dropoffs.$code";

export const meta: Route.MetaFunction = ({ data }) => [
  { title: data ? `Drop-off ${data.dropoff.code} — SMTN Cargo` : "Drop-off — SMTN Cargo" },
  { name: "robots", content: "noindex" },
];

export async function loader(args: Route.LoaderArgs) {
  const { app, userId } = await requireCustomer(args);
  const dropoff = await app.dropoff(userId, args.params.code);
  if (!dropoff || dropoff.status === "cancelled") throw redirect("/account");
  // Approved: show the price staff set on the order.
  let price: string | null = null;
  if (dropoff.status === "done" && dropoff.orderId) {
    const found = await (await getDb(args.request)).getOrder(dropoff.orderId);
    if (found) price = formatMoney(found.order.shipping, shippingCurrency(dropoff.from));
  }
  return { dropoff, price };
}

export async function action(args: Route.ActionArgs) {
  const { app, userId } = await requireCustomer(args);
  const form = await args.request.formData();
  if (form.get("intent") === "cancel") await app.cancelDropoff(userId, args.params.code);
  throw redirect("/account");
}

export default function DropoffPass({ loaderData }: Route.ComponentProps) {
  const { dropoff, price } = loaderData;
  const [params] = useSearchParams();
  const fetcher = useFetcher();
  const office = OFFICES.find((o) => o.city === CITY[dropoff.from].name);
  const { status } = dropoff;
  const air = dropoff.method === "air";
  const packages = air
    ? `${dropoff.boxes} box${dropoff.boxes === 1 ? "" : "es"}`
    : [dropoff.small && `${dropoff.small} small`, dropoff.large && `${dropoff.large} large`].filter(Boolean).join(" + ") + " barrel" + (dropoff.small + dropoff.large === 1 ? "" : "s");
  const quote = air ? quoteAir(dropoff.from, dropoff.to, totalCharged(dropoff.boxSizes)) : quoteOcean(dropoff.from, dropoff.to, dropoff.small, dropoff.large);
  const estimate = quote.shipping > 0 ? formatMoney(quote.shipping, quote.currency) : null;

  const cancel = () =>
    modals.openConfirmModal({
      title: "Cancel this drop-off?",
      children: <Text fz="sm">We take it out of the queue. You can fill in a new form any time.</Text>,
      labels: { confirm: "Cancel drop-off", cancel: "Keep it" },
      confirmProps: { color: "red" },
      onConfirm: () => fetcher.submit({ intent: "cancel" }, { method: "post" }),
    });

  const band = status === "done" ? "Approved" : status === "declined" ? "Not approved" : "Waiting for approval";

  return (
    <div className="cust-narrow" style={{ maxWidth: 460 }}>
      <Anchor component={Link} to="/account" fz="sm" fw={600}>
        <IconArrowLeft size={14} style={{ verticalAlign: -2 }} /> My orders
      </Anchor>

      {params.get("new") && status === "waiting" && (
        <div style={{ margin: "16px 0 0" }}>
          <h1 className="cust-h1">Sent.</h1>
          <p className="cust-lead">Your form is in our queue. Once we approve it, your reference number shows up here and in My orders.</p>
        </div>
      )}

      <div className="ticket" style={{ marginTop: 20 }}>
        <div className="ticket-band" data-status={status}>
          <span>{band}</span>
          <b>
            {CITY[dropoff.from].code} → {CITY[dropoff.to].code}
          </b>
        </div>
        {status === "done" ? (
          <Stack p={24} gap={10} align="center">
            <Text className="muted" fw={600}>
              Your reference number
            </Text>
            <div className="ticket-code num">{dropoff.orderId ? referenceCode(dropoff.orderId) : "—"}</div>
            {price && (
              <Text fw={700}>
                Shipping <span className="num">{price}</span>
              </Text>
            )}
            <Text fz="sm" className="muted" ta="center" maw={320}>
              Bring your {air ? "boxes" : "barrels"} to our {CITY[dropoff.from].name} office.
            </Text>
            {dropoff.orderId && (
              <Button component={Link} to={`/tracking/${dropoff.orderId}`} size="md" mt={6}>
                Track this order
              </Button>
            )}
          </Stack>
        ) : status === "declined" ? (
          <Stack p={24} gap={10}>
            <Text fw={800} fz={20} lh={1.2}>
              We couldn't approve this form.
            </Text>
            {dropoff.declineReason && <Text className="delivery-note">{dropoff.declineReason}</Text>}
            <Text fz="sm" className="muted">
              Fix what's needed and send a new form, or call the office.
            </Text>
            <Button component={Link} to="/form" size="md" mt={6}>
              Fill in a new form
            </Button>
          </Stack>
        ) : (
          <Stack p="22px 20px 24px" gap={12} align="center" className="queue-state">
            <span className="queue-icon" aria-hidden>
              <IconClockHour4 size={28} />
            </span>
            <Text fw={800} fz={20} ta="center" lh={1.2}>
              In the queue
            </Text>
            <Text fz="sm" className="muted" ta="center" maw={320}>
              We check your {air ? "box sizes and weights" : "barrels"} and the price, then approve it.
            </Text>
            {estimate && (
              <Text fw={700} ta="center">
                Estimated shipping <span className="num">{estimate}</span>
              </Text>
            )}
            <Text fz="xs" className="muted num">
              Form {dropoff.code}
            </Text>
          </Stack>
        )}
        <div className="ticket-tear" />
        <div className="ticket-row">
          <div>
            <small>Sending</small>
            {packages} · {dropoff.description}
          </div>
        </div>
        {air && dropoff.boxSizes.length > 0 && (
          <div className="ticket-row">
            <div>
              <small>Box sizes you sent</small>
              <ol className="size-list">
                {dropoff.boxSizes.map((b, i) => (
                  <li key={i} className="num">
                    {boxLine(b)}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
        <div className="ticket-row">
          <div>
            <small>From</small>
            {dropoff.sender.name} · {dropoff.sender.phone}
          </div>
        </div>
        <div className="ticket-row">
          <div>
            <small>To</small>
            {dropoff.receiver.name} · {dropoff.receiver.phone}
          </div>
        </div>
        {dropoff.notes && (
          <div className="ticket-row">
            <div>
              <small>Notes</small>
              {dropoff.notes}
            </div>
          </div>
        )}
      </div>

      {office && status !== "declined" && (
        <a className="order-card" href={`https://maps.google.com/?q=${encodeURIComponent(office.address)}`} target="_blank" rel="noreferrer" style={{ marginTop: 14 }}>
          <Group gap={12} wrap="nowrap" align="flex-start">
            <IconMapPin size={20} style={{ flexShrink: 0, marginTop: 2, color: "var(--blue)" }} />
            <div>
              <Text fw={750}>{office.name}</Text>
              <Text fz="sm" className="muted">
                {office.address}
              </Text>
              <Text fz="sm" className="muted">
                {HOURS}
              </Text>
            </div>
          </Group>
        </a>
      )}

      {status === "waiting" && (
        <Group justify="space-between" mt="lg">
          <Text fz="xs" className="muted">
            Sent {formatDate(dropoff.createdAt, true)}
          </Text>
          <Button variant="subtle" color="red" size="compact-sm" onClick={cancel} loading={fetcher.state !== "idle"}>
            Cancel drop-off
          </Button>
        </Group>
      )}
    </div>
  );
}
