import { Anchor, Button, Stack, Text, TextInput, Textarea } from "@mantine/core";
import { IconArrowLeft, IconCar, IconSteeringWheel, IconTruckDelivery } from "@tabler/icons-react";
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

const KIND_INFO: Record<string, { icon: typeof IconTruckDelivery; hint: string }> = {
  Courier: { icon: IconTruckDelivery, hint: "A courier company brings it to you." },
  Uber: { icon: IconCar, hint: "Sent with an Uber driver. We sort the details by phone." },
  "Our driver": { icon: IconSteeringWheel, hint: "Our own driver brings it to you." },
};

export default function DeliveryRequest({ loaderData, actionData }: Route.ComponentProps) {
  const { order } = loaderData;
  const [kind, setKind] = useState("Courier");
  const busy = useNavigation().state === "submitting";
  const errors = actionData && "errors" in actionData ? actionData.errors : undefined;

  return (
    <PublicPage>
      <div className="page page-narrow">
        <Anchor component={Link} to={`/tracking/${order.id}`} fz="sm" fw={600}>
          <IconArrowLeft size={14} style={{ verticalAlign: -2 }} /> Order {referenceCode(order.id)}
        </Anchor>
        <header className="page-head" style={{ marginTop: 12 }}>
          <h1 className="page-title">Request delivery</h1>
          <p className="page-lead">We'll call you to confirm the cost and a time once it's in {CITY[order.to].name}.</p>
        </header>

        {actionData && "sent" in actionData ? (
          <div className="tag">
            <div className="tag-kicker">Request sent</div>
            <h1 style={{ fontSize: 30 }}>We'll call you.</h1>
            <p>Our {CITY[order.to].name} team has your request and will be in touch to arrange it.</p>
            <Button component={Link} to={`/tracking/${order.id}`} size="md" variant="white" color="dark">
              Back to tracking
            </Button>
          </div>
        ) : (
          <Form method="post">
            <input type="hidden" name="kind" value={kind} />
            <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999 }} aria-hidden />
            <Stack gap="lg">
              <div role="radiogroup" aria-label="How should it get to you?">
                <Text fw={650} mb={8}>
                  How should it get to you?
                </Text>
                {KINDS.map((k) => {
                  const info = KIND_INFO[k];
                  return (
                    <button key={k} type="button" role="radio" aria-checked={kind === k} className="route-opt" data-active={kind === k || undefined} onClick={() => setKind(k)}>
                      <span className="route-opt-icon">
                        <info.icon size={22} />
                      </span>
                      <span className="route-opt-text">
                        <strong>{k}</strong>
                        <span>{info.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="cust-form">
                <Stack gap="md">
                  {kind !== "Uber" && <TextInput name="address" label="Delivery address" autoComplete="street-address" required error={errors?.address} />}
                  <TextInput name="phone" label="Phone" inputMode="tel" autoComplete="tel" required error={errors?.phone} />
                  <Textarea
                    name="notes"
                    label="Notes (optional)"
                    description="Gate codes, best time to call, anything the driver should know."
                    inputWrapperOrder={["label", "input", "description", "error"]}
                    autosize
                    minRows={3}
                  />
                </Stack>
              </div>
              <Button type="submit" size="lg" loading={busy}>
                Send request
              </Button>
            </Stack>
          </Form>
        )}
      </div>
    </PublicPage>
  );
}
