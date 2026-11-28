import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  CopyButton,
  Group,
  Menu,
  Modal,
  NumberInput,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import {
  IconCopy,
  IconDots,
  IconEdit,
  IconExternalLink,
  IconArrowLeft,
  IconMailForward,
  IconPrinter,
  IconTrash,
  IconTruckDelivery,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link, redirect, useFetcher, useSearchParams } from "react-router";
import { Owed } from "~/components/dash";
import { BookCourierDrawer, BookingSummary } from "~/components/courier";
import { LabelPrintBadge, OrderLabelsBadge, useLabelPrinter } from "~/components/labels";
import { MethodIcon, PaidBadge, StatusBadge } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { getDb, requireId } from "~/lib/data/index.server";
import { settings } from "~/lib/env.server";
import { CITY, formatDate, isEmail, isPhone, referenceCode } from "~/lib/format";
import { labelsForOrder, validLabelKeys, withPrints } from "~/lib/labels";
import { sendEmail } from "~/lib/mail/send.server";
import { orderConfirmation } from "~/lib/mail/templates";
import { volumetricWeight } from "~/lib/pricing";
import type { Route } from "./+types/dashboard.orders.$id";

export const meta: Route.MetaFunction = ({ data }) => [
  { title: data ? `Order ${referenceCode(data.order.id)} — SMTN Cargo` : "Order — SMTN Cargo" },
];

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireStaff(request);
  const id = requireId(params.id);
  const db = await getDb(request);
  const found = await db.getOrder(id);
  if (!found) throw new Response("Not found", { status: 404 });
  const [deliveries, prints] = await Promise.all([db.deliveryRequests(id), db.labelPrints({ orderId: id })]);
  const shipment = found.order.shipment;
  const labels = shipment ? withPrints(labelsForOrder(found.order, shipment.method, found.boxes), prints) : [];
  return { ...found, deliveries, labels, appUrl: settings().appUrl };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireStaff(request);
  const id = requireId(params.id);
  const db = await getDb(request);
  const found = await db.getOrder(id);
  if (!found) throw new Response("Not found", { status: 404 });
  const form = await request.formData();

  switch (form.get("intent")) {
    case "paid":
      await db.setPaid(id, form.get("value") === "true");
      return { ok: true };
    case "received":
      await db.setReceived(id, form.get("value") === "true");
      return { ok: true };
    case "edit": {
      const n = (key: string) => Math.max(0, Math.round(Number(form.get(key)) || 0));
      const description = String(form.get("description") ?? "").trim().slice(0, 300);
      if (description.length < 2) return { error: "Say what's inside." };
      await db.updateOrder(id, {
        description,
        notes: String(form.get("notes") ?? "").trim().slice(0, 1000),
        shipping: n("shipping"),
        clearance: n("clearance"),
      });
      return { saved: true };
    }
    case "receiver": {
      const text = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
      const name = text("name", 120);
      const rawPhone = text("phone", 30);
      const phone = rawPhone.startsWith("+") ? `+${rawPhone.replace(/\D/g, "")}` : rawPhone;
      const email = text("email", 200).toLowerCase();
      const receiverError: Record<string, string> = {};
      if (name.length < 2) receiverError.name = "Enter the receiver's name.";
      if (!isPhone(phone)) receiverError.phone = "Use the full number with country code, e.g. +2348031234567.";
      if (email && !isEmail(email)) receiverError.email = "That email doesn't look right.";
      if (Object.keys(receiverError).length) return { receiverError };
      await db.updateReceiver(id, { name, phone, email });
      return { receiverSaved: true };
    }
    case "staff-delivery": {
      if (!found.order.shipment) return { error: "This reference is not linked to a shipment." };
      const existing = await db.deliveryRequests(id);
      const available = existing.find((delivery) => !delivery.booking && !delivery.handled);
      const deliveryId = available?.id ?? await db.createStaffDelivery(id, found.order.receiver?.phone ?? "");
      return { staffDeliveryId: deliveryId };
    }
    case "labels-printed": {
      const shipment = found.order.shipment;
      if (!shipment) return { labelsPrinted: 0 };
      const keys = form.getAll("label").map(String);
      const printed = validLabelKeys(keys, labelsForOrder(found.order, shipment.method, found.boxes));
      await db.recordLabelPrints(printed);
      return { labelsPrinted: printed.length };
    }
    case "resend": {
      const { order } = found;
      const to = [order.sender?.email ?? "", order.receiver?.email ?? ""].filter(Boolean);
      if (!order.shipment || !to.length) return { error: "No email on file for this order." };
      const sent = await sendEmail(request, db, to, orderConfirmation(order, order.shipment.from, order.shipment.to, settings().appUrl));
      return { resent: sent };
    }
    case "delete":
      await db.deleteOrder(id);
      throw redirect(`/dashboard/shipments/${found.order.shipmentId}`);
  }
  throw new Response("Unknown action", { status: 400 });
}

export default function OrderDetail({ loaderData }: Route.ComponentProps) {
  const { order, boxes, deliveries, labels, appUrl } = loaderData;
  const shipment = order.shipment;
  const labelPrinter = useLabelPrinter(shipment, [order], appUrl);
  const fetcher = useFetcher<typeof action>();
  const [editing, edit] = useDisclosure(false);
  const [editingReceiver, editReceiver] = useDisclosure(false);
  const receiverFetcher = useFetcher<typeof action>();
  const deliveryFetcher = useFetcher<typeof action>();
  const [bookingDeliveryId, setBookingDeliveryId] = useState<number | null>(null);
  const startedDeliveryId = deliveryFetcher.data && "staffDeliveryId" in deliveryFetcher.data ? deliveryFetcher.data.staffDeliveryId : null;
  const bookingRequest = deliveries.find((delivery) => delivery.id === bookingDeliveryId);
  const receiverError = receiverFetcher.data && "receiverError" in receiverFetcher.data ? receiverFetcher.data.receiverError : undefined;
  const [params, setParams] = useSearchParams();
  const trackUrl = `${appUrl}/tracking/${order.id}`;

  useEffect(() => {
    if (params.get("created")) {
      notifications.show({
        color: "teal",
        title: `Order ${referenceCode(order.id)} created`,
        message: order.sender?.email || order.receiver?.email ? "Confirmation email sent." : "No email on file, so nothing was sent.",
      });
      setParams({}, { replace: true });
    }
  }, [params, setParams, order]);

  useEffect(() => {
    const data = fetcher.data;
    if (!data || fetcher.state !== "idle") return;
    if ("saved" in data) {
      edit.close();
      notifications.show({ color: "teal", message: "Changes saved" });
    }
    if ("resent" in data) notifications.show({ color: "teal", message: `Confirmation sent to ${data.resent} address${data.resent === 1 ? "" : "es"}` });
    if ("error" in data && data.error) notifications.show({ color: "red", message: data.error });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.data, fetcher.state]);

  useEffect(() => {
    const data = receiverFetcher.data;
    if (receiverFetcher.state !== "idle" || !data || !("receiverSaved" in data)) return;
    editReceiver.close();
    notifications.show({ color: "teal", message: "Receiver updated" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receiverFetcher.data, receiverFetcher.state]);

  useEffect(() => {
    if (deliveryFetcher.state === "idle" && startedDeliveryId && deliveries.some((delivery) => delivery.id === startedDeliveryId)) {
      setBookingDeliveryId(startedDeliveryId);
    }
  }, [deliveryFetcher.state, startedDeliveryId, deliveries]);

  const optimistic = (intent: string, value: boolean) =>
    fetcher.formData?.get("intent") === intent ? fetcher.formData.get("value") === "true" : value;

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: `Delete order ${referenceCode(order.id)}?`,
      children: (
        <Text fz="sm">
          This removes the order, its {boxes.length || order.packages} {boxes.length ? "boxes" : "packages"} and any delivery requests. The tracking link stops working. This can't be undone.
        </Text>
      ),
      labels: { confirm: "Delete order", cancel: "Keep it" },
      confirmProps: { color: "red" },
      onConfirm: () => fetcher.submit({ intent: "delete" }, { method: "post" }),
    });

  return (
    <Stack gap="lg" maw={1100}>
      <Group justify="space-between" align="center" wrap="wrap">
        <Button
          component={Link}
          to={shipment ? `/dashboard/shipments/${shipment.id}` : "/dashboard/shipments"}
          variant="default"
          size="sm"
          leftSection={<IconArrowLeft size={16} />}
          className="order-shipment-link"
        >
          Shipment {order.shipmentId}
        </Button>
        <Text fz="sm" className="muted">Order reference · {referenceCode(order.id)}</Text>
      </Group>

      <div className="label">
        <div className="label-band">
          <Group gap={8}>
            {shipment && <MethodIcon method={shipment.method} />}
            <span>Order</span>
          </Group>
          {shipment && <span className="wide">{CITY[shipment.from].code} → {CITY[shipment.to].code}</span>}
        </div>
        <Group justify="space-between" align="flex-end" p={20} gap="lg">
          <div>
            <div className="label-ref wide num">{referenceCode(order.id)}</div>
            <Group gap={8} mt={10}>
              {shipment && <StatusBadge status={shipment.status} />}
              <PaidBadge paid={order.paid} />
              {order.received && <StatusBadge status={4} staff={false} />}
              <OrderLabelsBadge labels={labels} />
            </Group>
          </div>
          <Group gap="sm">
            <Button
              leftSection={<IconPrinter size={18} />}
              onClick={() => labelPrinter.print(labels, `labels-${referenceCode(order.id)}.pdf`)}
              loading={labelPrinter.busy}
              disabled={!labels.length}
            >
              Print labels
            </Button>
            <Button variant="default" leftSection={<IconEdit size={18} />} onClick={edit.open}>
              Edit
            </Button>
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <Button variant="default" px="xs" aria-label="More actions">
                  <IconDots size={18} />
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconMailForward size={16} />} onClick={() => fetcher.submit({ intent: "resend" }, { method: "post" })}>
                  Resend confirmation email
                </Menu.Item>
                <CopyButton value={trackUrl}>
                  {({ copy }) => (
                    <Menu.Item leftSection={<IconCopy size={16} />} onClick={copy}>
                      Copy tracking link
                    </Menu.Item>
                  )}
                </CopyButton>
                <Menu.Item component="a" href={`/tracking/${order.id}/pickup`} target="_blank" leftSection={<IconExternalLink size={16} />}>
                  Open pickup pass
                </Menu.Item>
                <Menu.Divider />
                <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={confirmDelete}>
                  Delete order
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
        <div className="label-grid">
          <Party title="Sender" name={order.sender?.name} phone={order.sender?.phone} email={order.sender?.email} href={order.sender ? `/dashboard/customers/${order.sender.id}` : undefined} />
          <Party
            title="Receiver"
            name={order.receiver?.name}
            phone={order.receiver?.phone}
            email={order.receiver?.email}
            onEdit={editReceiver.open}
          />
          <div>
            <Text fz="xs" className="muted" fw={600}>
              Amount
            </Text>
            {shipment && <Owed shipping={order.shipping} clearance={order.clearance} from={shipment.from} to={shipment.to} />}
            <Stack gap={6} mt={8}>
              <Switch label="Paid" checked={optimistic("paid", order.paid)} color="green" onChange={(e) => fetcher.submit({ intent: "paid", value: String(e.currentTarget.checked) }, { method: "post" })} />
              <Switch
                label="Picked up"
                checked={optimistic("received", order.received)}
                color="teal"
                disabled={!shipment || shipment.status < 3}
                onChange={(e) => fetcher.submit({ intent: "received", value: String(e.currentTarget.checked) }, { method: "post" })}
              />
            </Stack>
          </div>
        </div>
      </div>

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        <div className="surface" style={{ padding: 20 }}>
          <Text fw={800} mb={6}>
            Contents
          </Text>
          <Text>{order.description}</Text>
          {order.notes && (
            <Alert color="smtn" variant="light" mt="md" title="Note for staff">
              {order.notes}
            </Alert>
          )}
          <Text fz="sm" className="muted" mt="md">
            Created {formatDate(order.createdAt, true)}
          </Text>
        </div>
        <div className="surface" style={{ padding: 20 }}>
          <Group justify="space-between" align="flex-start" mb={6}>
            <div>
              <Text fw={800}>Delivery</Text>
              <Text fz="sm" className="muted">Arrange a courier straight from this reference.</Text>
            </div>
            <Button
              leftSection={<IconTruckDelivery size={16} />}
              loading={deliveryFetcher.state !== "idle"}
              disabled={!shipment || !!deliveries.find((delivery) => delivery.booking)}
              onClick={() => deliveryFetcher.submit({ intent: "staff-delivery" }, { method: "post" })}
            >
              {deliveries.some((delivery) => delivery.booking) ? "Courier booked" : "Book a delivery"}
            </Button>
          </Group>
          {deliveries.find((delivery) => delivery.booking)?.booking && (
            <BookingSummary booking={deliveries.find((delivery) => delivery.booking)!.booking!} />
          )}
          {deliveries.length === 0 ? (
            <Text className="muted" fz="sm">
              No customer delivery requests. You can still start a courier booking above.
            </Text>
          ) : (
            deliveries.map((d) => (
              <Stack key={d.id} gap={2} py={8} style={{ borderTop: "1px solid var(--line)" }}>
                <Group gap={8}>
                  <Text fw={700}>
                    {d.kind} · {d.phone}
                  </Text>
                  <Badge size="sm" color={d.handled ? "green" : "blue"} variant="light">
                    {d.handled ? "Done" : "To do"}
                  </Badge>
                </Group>
                {d.address && <Text fz="sm">{d.address}</Text>}
                {d.notes && <Text fz="sm" className="muted">{d.notes}</Text>}
                <Text fz="xs" className="muted">
                  {formatDate(d.createdAt, true)}
                </Text>
              </Stack>
            ))
          )}
        </div>
      </SimpleGrid>

      {bookingRequest && shipment && (
        <BookCourierDrawer
          key={bookingRequest.id}
          job={{
            ...bookingRequest,
            orderId: order.id,
            receiverName: order.receiver?.name ?? "",
            receiverPhone: order.receiver?.phone ?? "",
            receiverEmail: order.receiver?.email ?? "",
            packages: boxes.length || order.packages,
            paid: order.paid,
            received: order.received,
            status: shipment.status,
            to: shipment.to,
          }}
          opened
          onClose={() => setBookingDeliveryId(null)}
        />
      )}

      {shipment?.method === "air" ? (
        <div className="surface" style={{ overflow: "hidden" }}>
          <Text fw={800} p="md" pb={0}>
            Boxes
          </Text>
          <Table.ScrollContainer minWidth={700}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Box</Table.Th>
                  <Table.Th>L × W × H (in)</Table.Th>
                  <Table.Th>Weight</Table.Th>
                  <Table.Th>Size weight</Table.Th>
                  <Table.Th>Label</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {boxes.map((b) => {
                  const label = labels.find((l) => l.kind === "box" && l.number === b.number);
                  return (
                    <Table.Tr key={b.id}>
                      <Table.Td fw={900} className="wide num">
                        {b.number}
                      </Table.Td>
                      <Table.Td className="num">
                        {b.length} × {b.width} × {b.height}
                      </Table.Td>
                      <Table.Td className="num">{b.weight} kg</Table.Td>
                      <Table.Td className="num muted">{volumetricWeight(b.length, b.width, b.height)} kg</Table.Td>
                      <Table.Td>
                        {label && (
                          <Group gap={6} wrap="nowrap">
                            <LabelPrintBadge label={label} />
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              onClick={() => labelPrinter.print([label], `label-${referenceCode(order.id)}-box-${b.number}.pdf`)}
                              disabled={labelPrinter.busy}
                              aria-label={`Print the label for box ${b.number}`}
                              title={`Print box ${b.number}'s label`}
                            >
                              <IconPrinter size={16} />
                            </ActionIcon>
                          </Group>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </div>
      ) : (
        <div className="surface" style={{ padding: 20 }}>
          <Text fw={800}>Barrels</Text>
          <Text className="num">
            {order.small} small · {order.large} large
          </Text>
        </div>
      )}

      <Modal opened={editingReceiver} onClose={editReceiver.close} title="Edit receiver" centered>
        <receiverFetcher.Form method="post" key={editingReceiver ? "open" : "closed"}>
          <input type="hidden" name="intent" value="receiver" />
          <Stack gap="md">
            <TextInput name="name" label="Name" defaultValue={order.receiver?.name} error={receiverError?.name} required />
            <TextInput
              name="phone"
              label="Phone"
              type="tel"
              className="num"
              defaultValue={order.receiver?.phone}
              placeholder="+2348031234567"
              error={receiverError?.phone}
              required
            />
            <TextInput
              name="email"
              label="Email"
              type="email"
              defaultValue={order.receiver?.email}
              description="Optional. They get tracking and pickup emails."
              inputWrapperOrder={["label", "input", "description", "error"]}
              error={receiverError?.email}
            />
            <Text fz="xs" className="muted">
              Only changes this order. The pickup pass and labels use the new details.
            </Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={editReceiver.close}>
                Cancel
              </Button>
              <Button type="submit" loading={receiverFetcher.state !== "idle"}>
                Save receiver
              </Button>
            </Group>
          </Stack>
        </receiverFetcher.Form>
      </Modal>

      <Modal opened={editing} onClose={edit.close} title={`Edit order ${referenceCode(order.id)}`} centered>
        <fetcher.Form method="post">
          <input type="hidden" name="intent" value="edit" />
          <Stack gap="md">
            <TextInput name="description" label="What's inside" defaultValue={order.description} required />
            <Textarea name="notes" label="Notes for staff" defaultValue={order.notes} autosize minRows={2} />
            <SimpleGrid cols={2}>
              <NumberInput name="shipping" label="Shipping" defaultValue={order.shipping} min={0} thousandSeparator="," />
              <NumberInput name="clearance" label="Clearance" defaultValue={order.clearance} min={0} thousandSeparator="," />
            </SimpleGrid>
            <Group justify="flex-end">
              <Button variant="default" onClick={edit.close}>
                Cancel
              </Button>
              <Button type="submit" loading={fetcher.state !== "idle"}>
                Save changes
              </Button>
            </Group>
          </Stack>
        </fetcher.Form>
      </Modal>
    </Stack>
  );
}

function Party({
  title,
  name,
  phone,
  email,
  href,
  onEdit,
}: {
  title: string;
  name?: string;
  phone?: string;
  email?: string;
  href?: string;
  onEdit?: () => void;
}) {
  return (
    <div>
      <Group gap={4} wrap="nowrap">
        <Text fz="xs" className="muted" fw={600}>
          {title}
        </Text>
        {onEdit && (
          <ActionIcon variant="subtle" color="gray" size="sm" onClick={onEdit} aria-label={`Edit ${title.toLowerCase()}`} title={`Edit ${title.toLowerCase()}`}>
            <IconEdit size={14} />
          </ActionIcon>
        )}
      </Group>
      {href ? (
        <Anchor component={Link} to={href} fw={800} fz="lg">
          {name || "—"}
        </Anchor>
      ) : (
        <Text fw={800} fz="lg">
          {name || "—"}
        </Text>
      )}
      {phone && (
        <Anchor href={`tel:${phone}`} fz="sm" display="block" className="num">
          {phone}
        </Anchor>
      )}
      {email ? (
        <Anchor href={`mailto:${email}`} fz="sm" display="block">
          {email}
        </Anchor>
      ) : (
        <Text fz="sm" className="muted">
          No email
        </Text>
      )}
    </div>
  );
}
