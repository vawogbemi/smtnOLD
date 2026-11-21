import { Anchor, Button, Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconArrowLeft, IconMapPin } from "@tabler/icons-react";
import QRCode from "qrcode";
import { Link, redirect, useFetcher, useSearchParams } from "react-router";
import { HOURS, OFFICES } from "~/components/site";
import { requireCustomer } from "~/lib/customer-auth.server";
import { settings } from "~/lib/env.server";
import { CITY, formatDate, referenceCode } from "~/lib/format";
import type { Route } from "./+types/_customer.account.dropoffs.$code";

export const meta: Route.MetaFunction = ({ data }) => [
  { title: data ? `Drop-off ${data.dropoff.code} — SMTN Cargo` : "Drop-off — SMTN Cargo" },
  { name: "robots", content: "noindex" },
];

export async function loader(args: Route.LoaderArgs) {
  const { app, userId } = await requireCustomer(args);
  const dropoff = await app.dropoff(userId, args.params.code);
  if (!dropoff || dropoff.status === "cancelled") throw redirect("/account");
  // Staff scan this at the counter; it opens the order form pre-filled.
  const qr = await QRCode.toString(`${settings().appUrl}/dashboard/new?dropoff=${dropoff.code}`, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
  return { dropoff, qr };
}

export async function action(args: Route.ActionArgs) {
  const { app, userId } = await requireCustomer(args);
  const form = await args.request.formData();
  if (form.get("intent") === "cancel") await app.cancelDropoff(userId, args.params.code);
  throw redirect("/account");
}

export default function DropoffPass({ loaderData }: Route.ComponentProps) {
  const { dropoff, qr } = loaderData;
  const [params] = useSearchParams();
  const fetcher = useFetcher();
  const office = OFFICES.find((o) => o.city === CITY[dropoff.from].name);
  const done = dropoff.status === "done";
  const packages =
    dropoff.method === "air"
      ? `${dropoff.boxes} box${dropoff.boxes === 1 ? "" : "es"}`
      : [dropoff.small && `${dropoff.small} small`, dropoff.large && `${dropoff.large} large`].filter(Boolean).join(" + ") + " barrel" + (dropoff.small + dropoff.large === 1 ? "" : "s");

  const cancel = () =>
    modals.openConfirmModal({
      title: "Cancel this drop-off?",
      children: <Text fz="sm">The code stops working. You can fill in a new form any time.</Text>,
      labels: { confirm: "Cancel drop-off", cancel: "Keep it" },
      confirmProps: { color: "red" },
      onConfirm: () => fetcher.submit({ intent: "cancel" }, { method: "post" }),
    });

  return (
    <div className="cust-narrow" style={{ maxWidth: 460 }}>
      <Anchor component={Link} to="/account" fz="sm" fw={600}>
        <IconArrowLeft size={14} style={{ verticalAlign: -2 }} /> My orders
      </Anchor>

      {params.get("new") && !done && (
        <div style={{ margin: "16px 0 0" }}>
          <h1 className="cust-h1">You're all set.</h1>
          <p className="cust-lead">Bring your {dropoff.method === "air" ? "boxes" : "barrels"} in and show this at the counter.</p>
        </div>
      )}

      <div className="ticket" style={{ marginTop: 20 }}>
        <div className="ticket-band">
          <span>{done ? "Dropped off" : "Drop-off code"}</span>
          <b>
            {CITY[dropoff.from].code} → {CITY[dropoff.to].code}
          </b>
        </div>
        {done ? (
          <Stack p={24} gap={10} align="center">
            <Text className="muted" fw={600}>
              Your reference number
            </Text>
            <div className="ticket-code num">{dropoff.orderId ? referenceCode(dropoff.orderId) : "—"}</div>
            {dropoff.orderId && (
              <Button component={Link} to={`/tracking/${dropoff.orderId}`} size="md" mt={6}>
                Track this order
              </Button>
            )}
          </Stack>
        ) : (
          <Stack p="20px 16px 24px" gap={14} align="center">
            <div className="ticket-qr" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for drop-off ${dropoff.code}`} />
            <div className="ticket-code num">{dropoff.code}</div>
            <Text fz="sm" className="muted" ta="center" maw={300}>
              Turn your screen brightness up so it scans first time.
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

      {office && !done && (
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

      {!done && (
        <Group justify="space-between" mt="lg">
          <Text fz="xs" className="muted">
            Filled in {formatDate(dropoff.createdAt, true)}
          </Text>
          <Button variant="subtle" color="red" size="compact-sm" onClick={cancel} loading={fetcher.state !== "idle"}>
            Cancel drop-off
          </Button>
        </Group>
      )}
    </div>
  );
}
