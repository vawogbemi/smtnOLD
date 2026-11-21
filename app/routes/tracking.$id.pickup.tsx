import { Alert, Anchor, Button, Group, Stack, Text } from "@mantine/core";
import { IconArrowLeft, IconCircleCheck } from "@tabler/icons-react";
import QRCode from "qrcode";
import { Form, Link, redirect } from "react-router";
import { PublicPage } from "~/components/site";
import { getStaff, requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import { settings } from "~/lib/env.server";
import { CITY, boxRange, referenceCode } from "~/lib/format";
import { clearanceCurrency, formatMoney, shippingCurrency } from "~/lib/pricing";
import type { Route } from "./+types/tracking.$id.pickup";

export const meta: Route.MetaFunction = () => [
  { title: "Pickup pass — SMTN Cargo" },
  { name: "robots", content: "noindex" },
];

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = Number(params.id);
  const db = await getDb(request);
  const pass = Number.isInteger(id) && id > 0 ? await db.pickupPass(id) : null;
  if (!pass) throw redirect(`/tracking?missing=${encodeURIComponent(params.id)}`);

  // The QR opens this order in the staff dashboard, where pickup is recorded.
  const qr = await QRCode.toString(`${settings().appUrl}/dashboard/orders/${pass.id}`, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#FFFFFF" },
  });
  const staff = await getStaff(request);
  return { pass, qr, isStaff: Boolean(staff) };
}

/** Only signed-in staff can record a pickup. */
export async function action({ request, params }: Route.ActionArgs) {
  await requireStaff(request);
  const db = await getDb(request);
  await db.setReceived(Number(params.id), true);
  return { pickedUp: true };
}

export default function PickupPass({ loaderData }: Route.ComponentProps) {
  const { pass, qr, isStaff } = loaderData;
  const owed = !pass.paid && (pass.shipping > 0 || pass.clearance > 0);
  const notYet = pass.status < 3;

  return (
    <PublicPage>
      <div className="page" style={{ maxWidth: 460 }}>
        <Anchor component={Link} to=".." relative="path" fz="sm" fw={600}>
          <IconArrowLeft size={14} style={{ verticalAlign: -2 }} /> Tracking
        </Anchor>

        {notYet && (
          <Alert color="blue" variant="light" title="Not ready yet" mt="md">
            This order hasn't arrived in {CITY[pass.to].name}. We'll email you when it's ready.
          </Alert>
        )}

        <div className="ticket" style={{ marginTop: 16 }}>
          <div className="ticket-band">
            <span>Pickup pass</span>
            <b>{CITY[pass.to].code}</b>
          </div>
          <Stack p="20px 16px 24px" gap={14} align="center">
            <div className="ticket-code num">{referenceCode(pass.id)}</div>
            <div className="ticket-qr" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label="QR code for staff" />
            <Text fz="sm" className="muted" ta="center" maw={300}>
              {pass.received ? "Already picked up." : `Show this at the ${CITY[pass.to].office}. Turn your screen brightness up.`}
            </Text>
          </Stack>
          <div className="ticket-tear" />
          <div className="ticket-row">
            <div>
              <small>For</small>
              <strong>{pass.receiverName || "—"}</strong>
            </div>
          </div>
          <div className="ticket-row">
            <div>
              <small>{pass.boxNumbers.length ? "Box numbers" : "Packages"}</small>
              <span className="wide num" style={{ fontWeight: 900, fontSize: 22 }}>
                {pass.boxNumbers.length ? boxRange(pass.boxNumbers) : pass.packages}
              </span>
            </div>
          </div>
          <div className="ticket-row">
            <div>
              <small>Balance</small>
              {owed ? (
                <Stack gap={0}>
                  {pass.shipping > 0 && (
                    <Text fw={800} c="red.7" className="num">
                      {formatMoney(pass.shipping, shippingCurrency(pass.from))} shipping
                    </Text>
                  )}
                  {pass.clearance > 0 && (
                    <Text fw={800} c="red.7" className="num">
                      {formatMoney(pass.clearance, clearanceCurrency(pass.to))} clearance
                    </Text>
                  )}
                </Stack>
              ) : (
                <Text fw={800} c="green.7">
                  Paid
                </Text>
              )}
            </div>
          </div>
        </div>

        {pass.received ? (
          <Group gap={8} c="green.7" mt="lg" justify="center">
            <IconCircleCheck />
            <Text fw={700}>Picked up</Text>
          </Group>
        ) : (
          isStaff && (
            <Form method="post" style={{ marginTop: 20 }}>
              <Button type="submit" fullWidth size="lg" color="green" disabled={notYet}>
                Record pickup
              </Button>
            </Form>
          )
        )}
      </div>
    </PublicPage>
  );
}
