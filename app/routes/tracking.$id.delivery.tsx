import {
  Alert,
  Anchor,
  Button,
  Container,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from "@mantine/core";
import { useState } from "react";
import { Form, Link, redirect, useNavigation } from "react-router";
import { PublicPage } from "~/components/site";
import { getDb } from "~/lib/data/index.server";
import { settings } from "~/lib/env.server";
import { CITY, referenceCode } from "~/lib/format";
import { sendLater } from "~/lib/mail/send.server";
import { deliveryRequestNotice } from "~/lib/mail/templates";
import type { Route } from "./+types/tracking.$id.delivery";

export const meta: Route.MetaFunction = () => [
  { title: "Request delivery — SMTN Cargo" },
  { name: "robots", content: "noindex" },
];

const KINDS = ["Courier", "Uber", "Our driver"];

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = Number(params.id);
  const db = await getDb(request);
  const order = Number.isInteger(id) && id > 0 ? await db.tracking(id) : null;
  if (!order) throw redirect(`/tracking?missing=${encodeURIComponent(params.id)}`);
  return { order };
}

export async function action({ request, params }: Route.ActionArgs) {
  const id = Number(params.id);
  const db = await getDb(request);
  const order = await db.tracking(id);
  if (!order) throw new Response("Not found", { status: 404 });

  const form = await request.formData();
  if (form.get("website")) return { sent: true }; // bot trap
  const text = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
  const kind = KINDS.includes(text("kind", 20)) ? text("kind", 20) : "Courier";
  const address = text("address", 300);
  const phone = text("phone", 30);
  const notes = text("notes", 1000);

  const errors: Record<string, string> = {};
  if (kind !== "Uber" && address.length < 6) errors.address = "Enter the full delivery address.";
  if (phone.replace(/\D/g, "").length < 7) errors.phone = "Enter a phone number the driver can call.";
  if (Object.keys(errors).length) return { errors };

  await db.addDeliveryRequest({ orderId: id, kind, address, phone, notes });
  sendLater(request, db, settings().opsEmail, deliveryRequestNotice(id, { kind, address, phone, notes }, settings().appUrl));
  return { sent: true };
}

export default function DeliveryRequest({ loaderData, actionData }: Route.ComponentProps) {
  const { order } = loaderData;
  const [kind, setKind] = useState("Courier");
  const busy = useNavigation().state === "submitting";
  const errors = actionData && "errors" in actionData ? actionData.errors : undefined;

  return (
    <PublicPage>
      <Container size="xs" py={{ base: 32, sm: 64 }}>
        <Stack gap="lg">
          <div>
            <Text fz="sm" fw={700} className="muted wide num">
              {referenceCode(order.id)}
            </Text>
            <Title order={1} fz={{ base: 30, sm: 38 }}>
              Request delivery
            </Title>
            <Text className="muted" mt={6}>
              We'll call you to confirm the cost and a time once it's in {CITY[order.to].name}.
            </Text>
          </div>

          {actionData && "sent" in actionData ? (
            <Alert color="green" title="Request sent">
              Our {CITY[order.to].name} team has your request and will call you.{" "}
              <Anchor component={Link} to={`/tracking/${order.id}`}>
                Back to tracking
              </Anchor>
            </Alert>
          ) : (
            <Form method="post">
              <Stack gap="md">
                <input type="hidden" name="kind" value={kind} />
                <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999 }} aria-hidden />
                <div>
                  <Text fw={600} fz="sm" mb={6}>
                    How should it get to you?
                  </Text>
                  <SegmentedControl fullWidth value={kind} onChange={setKind} data={KINDS} />
                </div>
                {kind !== "Uber" && (
                  <TextInput name="address" label="Delivery address" autoComplete="street-address" required error={errors?.address} />
                )}
                <TextInput name="phone" label="Phone" inputMode="tel" autoComplete="tel" required error={errors?.phone} />
                <Textarea name="notes" label="Notes" description="Gate codes, best time to call, anything the driver should know." autosize minRows={3} />
                <Button type="submit" size="md" loading={busy}>
                  Send request
                </Button>
              </Stack>
            </Form>
          )}
        </Stack>
      </Container>
    </PublicPage>
  );
}
