import { Alert, Anchor, Button, Container, Group, Stack, Text } from "@mantine/core";
import { IconCircleCheck } from "@tabler/icons-react";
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
    color: { dark: "#0E1B2C", light: "#FFFFFF" },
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
      <Container size="xs" py={{ base: 32, sm: 64 }}>
        <Stack gap="lg">
          <div className="label">
            <div className="label-band">
              <span>Pickup pass</span>
              <span className="wide">{CITY[pass.to].code}</span>
            </div>
            <Stack p={24} gap="lg" align="center">
              <div className="label-ref wide num">{referenceCode(pass.id)}</div>
              <div
                aria-label="QR code for staff"
                role="img"
                style={{ width: 200, height: 200 }}
                dangerouslySetInnerHTML={{ __html: qr }}
              />
              <Stack gap={2} align="center">
                <Text fz="sm" className="muted">
                  For
                </Text>
                <Text fw={800} fz="xl">
                  {pass.receiverName || "—"}
                </Text>
              </Stack>
            </Stack>
            <div className="label-grid">
              <div>
                <Text fz="xs" className="muted" fw={600}>
                  {pass.boxNumbers.length ? "Box numbers" : "Packages"}
                </Text>
                <Text fw={900} fz={28} className="wide num">
                  {pass.boxNumbers.length ? boxRange(pass.boxNumbers) : pass.packages}
                </Text>
              </div>
              <div>
                <Text fz="xs" className="muted" fw={600}>
                  Balance
                </Text>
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

          {notYet && (
            <Alert color="amber" variant="light" title="Not ready yet">
              This order hasn't arrived in {CITY[pass.to].name}. We'll email you when it's ready.
            </Alert>
          )}

          {pass.received ? (
            <Group gap={8} c="green.7">
              <IconCircleCheck />
              <Text fw={700}>Picked up</Text>
            </Group>
          ) : isStaff ? (
            <Form method="post">
              <Button type="submit" fullWidth size="lg" color="green" disabled={notYet}>
                Record pickup
              </Button>
            </Form>
          ) : (
            <Text fz="sm" className="muted" ta="center">
              Show this screen at the {CITY[pass.to].office}. Staff scan the code to hand over your packages.
            </Text>
          )}

          <Anchor component={Link} to=".." relative="path" ta="center" fz="sm">
            Back to tracking
          </Anchor>
        </Stack>
      </Container>
    </PublicPage>
  );
}
