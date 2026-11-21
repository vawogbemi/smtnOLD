import { Alert, Anchor, Button, Container, Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconArrowLeft, IconMapPin } from "@tabler/icons-react";
import QRCode from "qrcode";
import { Link, redirect, useFetcher, useSearchParams } from "react-router";
import { OFFICES } from "~/components/site";
import { requireCustomer } from "~/lib/customer-auth.server";
import { settings } from "~/lib/env.server";
import { CITY, METHOD, formatDate, referenceCode } from "~/lib/format";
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

  const cancel = () =>
    modals.openConfirmModal({
      title: "Cancel this drop-off?",
      children: <Text fz="sm">The code stops working. You can fill in a new form any time.</Text>,
      labels: { confirm: "Cancel drop-off", cancel: "Keep it" },
      confirmProps: { color: "red" },
      onConfirm: () => fetcher.submit({ intent: "cancel" }, { method: "post" }),
    });

  return (
    <Container size="xs" py={{ base: 24, sm: 48 }}>
      <Stack gap="lg">
        <Anchor component={Link} to="/account" fz="sm">
          <Group gap={4} component="span">
            <IconArrowLeft size={14} /> My orders
          </Group>
        </Anchor>

        {params.get("new") && !done && (
          <Alert color="blue" variant="light" title="You're all set">
            Bring your {dropoff.method === "air" ? "boxes" : "barrels"} to our {office?.name ?? "office"} and show this code at the counter.
          </Alert>
        )}

        {done ? (
          <div className="pass">
            <div className="pass-band">
              <span>Dropped off</span>
              <span>{CITY[dropoff.from].code} → {CITY[dropoff.to].code}</span>
            </div>
            <Stack p={24} gap="sm" align="center" ta="center">
              <Text className="muted">Your reference number</Text>
              <div className="pass-code num">{dropoff.orderId ? referenceCode(dropoff.orderId) : "—"}</div>
              {dropoff.orderId && (
                <Button component={Link} to={`/tracking/${dropoff.orderId}`} mt="sm">
                  Track this order
                </Button>
              )}
            </Stack>
          </div>
        ) : (
          <div className="pass">
            <div className="pass-band">
              <span>Drop-off code</span>
              <span>{CITY[dropoff.from].code} → {CITY[dropoff.to].code}</span>
            </div>
            <Stack p={24} gap="md" align="center">
              <div className="pass-code num">{dropoff.code}</div>
              <div style={{ width: "min(240px, 70vw)", aspectRatio: "1" }} dangerouslySetInnerHTML={{ __html: qr }} aria-label={`QR code for drop-off ${dropoff.code}`} role="img" />
              <Text fz="sm" className="muted" ta="center">
                Show this at the counter. Staff scan it, weigh your {dropoff.method === "air" ? "boxes" : "barrels"} and give you your reference number.
              </Text>
            </Stack>
          </div>
        )}

        <div className="surface" style={{ padding: 20 }}>
          <Stack gap={10}>
            <Row label="Sending" value={`${METHOD[dropoff.method]}, ${CITY[dropoff.from].name} → ${CITY[dropoff.to].name}`} />
            <Row
              label={dropoff.method === "air" ? "Boxes" : "Barrels"}
              value={
                dropoff.method === "air"
                  ? String(dropoff.boxes)
                  : [dropoff.small && `${dropoff.small} small`, dropoff.large && `${dropoff.large} large`].filter(Boolean).join(", ")
              }
            />
            <Row label="What's inside" value={dropoff.description} />
            <Row label="From" value={`${dropoff.sender.name} · ${dropoff.sender.phone}`} />
            <Row label="To" value={`${dropoff.receiver.name} · ${dropoff.receiver.phone}`} />
            {dropoff.notes && <Row label="Notes" value={dropoff.notes} />}
            <Text fz="xs" className="muted">
              Filled in {formatDate(dropoff.createdAt, true)}
            </Text>
          </Stack>
        </div>

        {office && !done && (
          <Group gap={8} wrap="nowrap" align="flex-start">
            <IconMapPin size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <Text fz="sm">
              <strong>{office.name}</strong>, {office.address}.{" "}
              <Anchor href={`tel:${office.tel}`}>{office.phone}</Anchor>
            </Text>
          </Group>
        )}

        {!done && (
          <Group justify="space-between">
            <Button component={Link} to="/form" variant="default">
              Fill in another
            </Button>
            <Button variant="subtle" color="red" onClick={cancel} loading={fetcher.state !== "idle"}>
              Cancel drop-off
            </Button>
          </Group>
        )}
      </Stack>
    </Container>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Group justify="space-between" align="flex-start" wrap="nowrap" gap="md">
      <Text fz="sm" className="muted" style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Text fz="sm" fw={600} ta="right">
        {value}
      </Text>
    </Group>
  );
}
