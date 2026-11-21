import { Alert, Anchor, Badge, Button, Group, Stack, Table, Text, TextInput, Textarea } from "@mantine/core";
import { IconMail } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useEffect, useState } from "react";
import { Link, useFetcher, useNavigate } from "react-router";
import { Empty, Owed } from "~/components/dash";
import { PaidBadge, RouteText, StatusBadge } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { getDb, requireId } from "~/lib/data/index.server";
import { formatDate, isEmail, isPhone, needsFixing, referenceCode } from "~/lib/format";
import { sendEmail } from "~/lib/mail/send.server";
import { customerMessage } from "~/lib/mail/templates";
import type { Route } from "./+types/dashboard.customers.$id";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireStaff(request);
  const id = requireId(params.id);
  const db = await getDb(request);
  const customer = await db.getCustomer(id);
  if (!customer) throw new Response("Not found", { status: 404 });
  return { customer, orders: await db.ordersForCustomer(id) };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireStaff(request);
  const id = requireId(params.id);
  const db = await getDb(request);
  const customer = await db.getCustomer(id);
  if (!customer) throw new Response("Not found", { status: 404 });
  const form = await request.formData();
  const text = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);

  if (form.get("intent") === "email") {
    const subject = text("subject", 150);
    const message = text("message", 5000);
    if (!customer.email) return { emailError: "Add an email address for this customer first." };
    if (!subject || !message) return { emailError: "Write a subject and a message." };
    await sendEmail(request, db, customer.email, customerMessage(customer.name, subject, message));
    return { emailed: customer.email };
  }

  const name = text("name", 120);
  const email = text("email", 200).toLowerCase();
  const rawPhone = text("phone", 30);
  const phone = rawPhone.startsWith("+") ? `+${rawPhone.replace(/\D/g, "")}` : rawPhone;
  const error: Record<string, string> = {};
  if (name.length < 2 || !/\p{L}/u.test(name)) error.name = "Enter the customer's name.";
  if (email && !isEmail(email)) error.email = "That email doesn't look right.";
  if (!isPhone(phone)) error.phone = "Use the full number with country code, e.g. +2348031234567.";
  if (Object.keys(error).length) return { error };
  const result = await db.updateCustomer(id, { name, email, phone });
  if (result === "phone-taken") return { error: { phone: "Another customer already has this phone number." } };
  return { saved: true };
}

export default function CustomerDetail({ loaderData }: Route.ComponentProps) {
  const { customer, orders } = loaderData;
  const fetcher = useFetcher<typeof action>();
  const navigate = useNavigate();
  const error = fetcher.data && "error" in fetcher.data ? (fetcher.data.error as Record<string, string> | undefined) : undefined;

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && "saved" in fetcher.data) {
      notifications.show({ color: "teal", message: "Customer saved" });
    }
  }, [fetcher.state, fetcher.data]);

  const unpaid = orders.filter((o) => !o.paid);

  return (
    <Stack gap="lg">
      <fetcher.Form method="post" className="surface" style={{ padding: 20 }} key={customer.id}>
        <Group justify="space-between" align="flex-start" mb="md">
          <div>
            <Group gap="sm">
              <Text fz={26} fw={800} lh={1.2}>
                {customer.name || "Unnamed"}
              </Text>
              {needsFixing(customer) && (
                <Badge color="dark" variant="outline">
                  Check details
                </Badge>
              )}
            </Group>
            <Anchor href={`tel:${customer.phone}`} className="num">
              {customer.phone}
            </Anchor>
            <Text fz="sm" className="muted">
              Customer since {formatDate(customer.createdAt)} · {orders.length} orders · {unpaid.length} unpaid
            </Text>
          </div>
        </Group>
        {needsFixing(customer) && (
          <Alert color="dark" variant="light" mb="md">
            The name or phone number looks wrong (they may have been swapped). Fix them below.
          </Alert>
        )}
        <Group align="flex-start" gap="sm">
          <TextInput name="name" label="Name" defaultValue={customer.name} error={error?.name} style={{ flex: 1, minWidth: 200 }} />
          <TextInput
            name="phone"
            label="Phone"
            inputMode="tel"
            defaultValue={customer.phone}
            error={error?.phone}
            style={{ flex: 1, minWidth: 180 }}
          />
          <TextInput
            name="email"
            label="Email"
            type="email"
            defaultValue={customer.email}
            error={error?.email}
            description={customer.email ? undefined : "Add one so they get tracking and pickup emails."}
            inputWrapperOrder={["label", "input", "description", "error"]}
            style={{ flex: 1, minWidth: 220 }}
          />
          <Button type="submit" variant="default" mt={25} loading={fetcher.state !== "idle"}>
            Save
          </Button>
        </Group>
      </fetcher.Form>

      <EmailCustomer email={customer.email} name={customer.name} key={`mail-${customer.id}`} />

      {orders.length === 0 ? (
        <Empty title="No orders yet" />
      ) : (
        <div className="surface" style={{ overflow: "hidden" }}>
          <Table.ScrollContainer minWidth={640}>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Ref</Table.Th>
                  <Table.Th>Route</Table.Th>
                  <Table.Th>To</Table.Th>
                  <Table.Th>Stage</Table.Th>
                  <Table.Th>Amount</Table.Th>
                  <Table.Th>Payment</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {orders.map((o) => (
                  <Table.Tr key={o.id} className="row-link" onClick={() => navigate(`/dashboard/orders/${o.id}`)}>
                    <Table.Td>
                      <Anchor component={Link} to={`/dashboard/orders/${o.id}`} fw={800} className="num" onClick={(e) => e.stopPropagation()}>
                        {referenceCode(o.id)}
                      </Anchor>
                      <Text fz="xs" className="muted">
                        {formatDate(o.createdAt)}
                      </Text>
                    </Table.Td>
                    <Table.Td>{o.shipment && <RouteText from={o.shipment.from} to={o.shipment.to} size="sm" />}</Table.Td>
                    <Table.Td>
                      <Text fz="sm">{o.receiver?.name}</Text>
                    </Table.Td>
                    <Table.Td>{o.shipment && <StatusBadge status={o.shipment.status} />}</Table.Td>
                    <Table.Td>{o.shipment && <Owed shipping={o.shipping} clearance={o.clearance} from={o.shipment.from} to={o.shipment.to} />}</Table.Td>
                    <Table.Td>
                      <PaidBadge paid={o.paid} />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </div>
      )}
    </Stack>
  );
}

function EmailCustomer({ email, name }: { email: string; name: string }) {
  const fetcher = useFetcher<typeof action>();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const data = fetcher.state === "idle" ? fetcher.data : undefined;
  const error = data && "emailError" in data ? data.emailError : undefined;

  useEffect(() => {
    if (data && "emailed" in data) {
      notifications.show({ color: "teal", message: `Email sent to ${data.emailed}` });
      setSubject("");
      setMessage("");
    }
  }, [data]);

  return (
    <fetcher.Form method="post" className="surface" style={{ padding: 20 }}>
      <input type="hidden" name="intent" value="email" />
      <Group justify="space-between" mb="sm">
        <Text fw={800}>Email {name || "this customer"}</Text>
        <Text fz="sm" className="muted">
          {email || "No email on file"}
        </Text>
      </Group>
      {!email ? (
        <Text fz="sm" className="muted">
          Add their email address above to send them messages.
        </Text>
      ) : (
        <Stack gap="sm">
          <TextInput name="subject" label="Subject" required value={subject} onChange={(e) => setSubject(e.currentTarget.value)} placeholder="Your boxes are ready" />
          <Textarea name="message" label="Message" required autosize minRows={4} value={message} onChange={(e) => setMessage(e.currentTarget.value)} error={error} />
          <Group>
            <Button type="submit" leftSection={<IconMail size={18} />} loading={fetcher.state !== "idle"} disabled={!subject.trim() || !message.trim()}>
              Send email
            </Button>
          </Group>
        </Stack>
      )}
    </fetcher.Form>
  );
}
