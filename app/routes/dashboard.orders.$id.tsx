import {
  Alert,
  Anchor,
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
  IconMailForward,
  IconPrinter,
  IconTrash,
} from "@tabler/icons-react";
import { useEffect } from "react";
import { Link, redirect, useFetcher, useSearchParams } from "react-router";
import { Owed } from "~/components/dash";
import { MethodIcon, PaidBadge, StatusBadge } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { getDb, requireId } from "~/lib/data/index.server";
import { settings } from "~/lib/env.server";
import { CITY, formatDate, referenceCode } from "~/lib/format";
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
  const deliveries = await db.deliveryRequests(id);
  return { ...found, deliveries, appUrl: settings().appUrl };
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
  const { order, boxes, deliveries, appUrl } = loaderData;
  const shipment = order.shipment;
  const fetcher = useFetcher<typeof action>();
  const [editing, edit] = useDisclosure(false);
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

  const optimistic = (intent: string, value: boolean) =>
    fetcher.formData?.get("intent") === intent ? fetcher.formData.get("value") === "true" : value;

  const printLabels = async () => {
    if (!shipment) return;
    const { printLabels } = await import("~/lib/pdf.client");
    await printLabels(order, shipment, boxes, appUrl);
  };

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
      <Group justify="space-between" align="flex-start">
        <Anchor component={Link} to={shipment ? `/dashboard/shipments/${shipment.id}` : "/dashboard/shipments"} fz="sm">
          Shipment {order.shipmentId}
        </Anchor>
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
            </Group>
          </div>
          <Group gap="sm">
            <Button leftSection={<IconPrinter size={18} />} onClick={printLabels}>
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
          <Party title="Receiver" name={order.receiver?.name} phone={order.receiver?.phone} email={order.receiver?.email} />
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
            <Alert color="amber" variant="light" mt="md" title="Note for staff">
              {order.notes}
            </Alert>
          )}
          <Text fz="sm" className="muted" mt="md">
            Created {formatDate(order.createdAt, true)}
          </Text>
        </div>
        <div className="surface" style={{ padding: 20 }}>
          <Text fw={800} mb={6}>
            Delivery requests
          </Text>
          {deliveries.length === 0 ? (
            <Text className="muted" fz="sm">
              None. Customers can ask for delivery from their tracking page.
            </Text>
          ) : (
            deliveries.map((d) => (
              <Stack key={d.id} gap={2} py={8} style={{ borderTop: "1px solid var(--line)" }}>
                <Text fw={700}>
                  {d.kind} · {d.phone}
                </Text>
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

      {shipment?.method === "air" ? (
        <div className="surface" style={{ overflow: "hidden" }}>
          <Text fw={800} p="md" pb={0}>
            Boxes
          </Text>
          <Table.ScrollContainer minWidth={560}>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Box</Table.Th>
                  <Table.Th>L × W × H (in)</Table.Th>
                  <Table.Th>Weight</Table.Th>
                  <Table.Th>Size weight</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {boxes.map((b) => (
                  <Table.Tr key={b.id}>
                    <Table.Td fw={900} className="wide num">
                      {b.number}
                    </Table.Td>
                    <Table.Td className="num">
                      {b.length} × {b.width} × {b.height}
                    </Table.Td>
                    <Table.Td className="num">{b.weight} kg</Table.Td>
                    <Table.Td className="num muted">{volumetricWeight(b.length, b.width, b.height)} kg</Table.Td>
                  </Table.Tr>
                ))}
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

function Party({ title, name, phone, email, href }: { title: string; name?: string; phone?: string; email?: string; href?: string }) {
  return (
    <div>
      <Text fz="xs" className="muted" fw={600}>
        {title}
      </Text>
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
