import {
  ActionIcon,
  Anchor,
  Badge,
  Button,
  CloseButton,
  Group,
  Menu,
  SegmentedControl,
  Stack,
  Stepper,
  Switch,
  Table,
  Tabs,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconChevronDown, IconFileDownload, IconMail, IconPlayerTrackNext, IconPrinter, IconSearch } from "@tabler/icons-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useFetcher } from "react-router";
import { CopyPhone, Empty, Owed } from "~/components/dash";
import { type MatchField, searchOrders } from "~/lib/search";
import { LabelPrintBadge, OrderLabelsBadge, useLabelPrinter } from "~/components/labels";
import { type LabelWithPrints, labelsForShipment, validLabelKeys, withPrints } from "~/lib/labels";
import type { Order } from "~/lib/types";
import { MethodIcon, RouteText } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { getDb, requireId } from "~/lib/data/index.server";
import { settings } from "~/lib/env.server";
import { CITY, METHOD, STATUSES, formatDate, referenceCode, statusLabel } from "~/lib/format";
import { sendEmail } from "~/lib/mail/send.server";
import { readyForPickup, shipmentMessage } from "~/lib/mail/templates";
import type { Route } from "./+types/dashboard.shipments.$id";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireStaff(request);
  const id = requireId(params.id);
  const db = await getDb(request);
  const shipment = await db.getShipment(id);
  if (!shipment) throw new Response("Not found", { status: 404 });
  const [orders, boxes, prints] = await Promise.all([
    db.ordersForShipment(id),
    db.boxesForShipment(id),
    db.labelPrints({ shipmentId: id }),
  ]);
  const labels = withPrints(labelsForShipment(orders, shipment.method, boxes), prints);
  return { shipment, orders, boxes, labels, appUrl: settings().appUrl };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireStaff(request);
  const id = requireId(params.id);
  const db = await getDb(request);
  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "paid" || intent === "received") {
    const orderId = Number(form.get("order"));
    const value = form.get("value") === "true";
    const orders = await db.ordersForShipment(id);
    if (!orders.some((o) => o.id === orderId)) throw new Response("Not found", { status: 404 });
    if (intent === "paid") await db.setPaid(orderId, value);
    else await db.setReceived(orderId, value);
    return { ok: true };
  }

  if (intent === "labels-printed") {
    const shipment = await db.getShipment(id);
    if (!shipment) throw new Response("Not found", { status: 404 });
    const [orders, boxes] = await Promise.all([db.ordersForShipment(id), db.boxesForShipment(id)]);
    const keys = form.getAll("label").map(String);
    const printed = validLabelKeys(keys, labelsForShipment(orders, shipment.method, boxes));
    await db.recordLabelPrints(printed);
    return { labelsPrinted: printed.length };
  }

  if (intent === "advance") {
    const shipment = await db.advanceShipment(id);
    if (!shipment) throw new Response("Not found", { status: 404 });
    let emailed = 0;
    if (shipment.status === 4) {
      const [orders, boxes] = await Promise.all([db.ordersForShipment(id), db.boxesForShipment(id)]);
      for (const order of orders.filter((o) => !o.received)) {
        const to = [order.sender?.email ?? "", order.receiver?.email ?? ""].filter(Boolean);
        if (!to.length) continue;
        const numbers = boxes.filter((b) => b.orderId === order.id).map((b) => b.number);
        emailed += await sendEmail(request, db, to, readyForPickup(order, shipment.to, numbers, settings().appUrl));
      }
    }
    return { advanced: statusLabel(shipment.status, true), emailed };
  }

  if (intent === "message") {
    const subject = String(form.get("subject") ?? "").trim().slice(0, 150);
    const message = String(form.get("message") ?? "").trim().slice(0, 4000);
    if (!subject || !message) return { error: "Write a subject and a message." };
    const orders = await db.ordersForShipment(id);
    let sent = 0;
    for (const order of orders) {
      const to = [order.sender?.email ?? "", order.receiver?.email ?? ""].filter(Boolean);
      if (to.length) sent += await sendEmail(request, db, to, shipmentMessage(subject, message, order.id, settings().appUrl));
    }
    return { messaged: sent };
  }

  throw new Response("Unknown action", { status: 400 });
}

export default function ShipmentDetail({ loaderData }: Route.ComponentProps) {
  const { shipment, orders, boxes, labels, appUrl } = loaderData;
  const fetcher = useFetcher<typeof action>();
  const next = STATUSES[shipment.status + 1];
  const withEmail = orders.filter((o) => o.sender?.email || o.receiver?.email).length;
  const labelPrinter = useLabelPrinter(shipment, orders, appUrl);
  const unprinted = labels.filter((l) => !l.times);
  const labelsByOrder = useMemo(() => {
    const map = new Map<number, LabelWithPrints[]>();
    for (const l of labels) map.set(l.orderId, [...(map.get(l.orderId) ?? []), l]);
    return map;
  }, [labels]);

  const [query, setQuery] = useState("");
  const searchText = useDeferredValue(query).trim();
  const searching = searchText !== "";
  const boxNumbers = useMemo(() => {
    const map = new Map<number, number[]>();
    for (const b of boxes) map.set(b.orderId, [...(map.get(b.orderId) ?? []), b.number]);
    return map;
  }, [boxes]);
  const search = useMemo(() => searchOrders(orders, searchText, boxNumbers), [orders, searchText, boxNumbers]);
  // A new shipment starts with a clear search.
  useEffect(() => setQuery(""), [shipment.id]);

  useEffect(() => {
    const data = fetcher.data;
    if (!data || fetcher.state !== "idle") return;
    if ("advanced" in data) {
      notifications.show({
        color: "teal",
        title: `Shipment ${shipment.id} is now ${data.advanced}`,
        message: data.emailed ? `Pickup emails sent to ${data.emailed} addresses.` : undefined,
      });
    }
    if ("messaged" in data) {
      notifications.show({ color: "teal", title: "Message sent", message: `${data.messaged} emails sent.` });
    }
  }, [fetcher.data, fetcher.state, shipment.id]);

  const confirmAdvance = () =>
    modals.openConfirmModal({
      title: `Move shipment ${shipment.id} to “${next.staffLabel}”?`,
      children: (
        <Text fz="sm">
          {next.value === 1
            ? "New orders on this route will start a fresh shipment."
            : next.value === 4
              ? `Customers with an email on file (${withEmail} orders) get their pickup pass by email.`
              : "Customers see the new stage on their tracking page."}
        </Text>
      ),
      labels: { confirm: `Move to ${next.staffLabel}`, cancel: "Cancel" },
      onConfirm: () => fetcher.submit({ intent: "advance" }, { method: "post" }),
    });

  const downloadManifest = async () => {
    const { printManifest } = await import("~/lib/pdf.client");
    await printManifest(shipment, orders, boxes);
  };

  return (
    <Stack gap="lg">
      <div className="surface" style={{ padding: 20 }}>
        <Group justify="space-between" align="flex-start" mb="lg" gap="md">
          <div>
            <Group gap={10}>
              <MethodIcon method={shipment.method} size={22} />
              <RouteText from={shipment.from} to={shipment.to} size="lg" />
            </Group>
            <Text className="muted" fz="sm" mt={4}>
              Shipment {shipment.id} · {METHOD[shipment.method]} · {shipment.packages} packages · updated{" "}
              {formatDate(shipment.lastUpdated, true)}
            </Text>
          </div>
          <Group gap="sm">
            <Button variant="default" leftSection={<IconFileDownload size={18} />} onClick={downloadManifest} disabled={!orders.length}>
              Manifest PDF
            </Button>
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <Button
                  variant="default"
                  leftSection={<IconPrinter size={18} />}
                  rightSection={<IconChevronDown size={16} />}
                  loading={labelPrinter.busy}
                  disabled={!labels.length}
                >
                  Print labels
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item
                  rightSection={<Text fz="xs" className="num muted">{labels.length}</Text>}
                  onClick={() => labelPrinter.print(labels, `labels-shipment-${shipment.id}.pdf`)}
                >
                  All labels
                </Menu.Item>
                <Menu.Item
                  rightSection={<Text fz="xs" className="num muted">{unprinted.length}</Text>}
                  disabled={!unprinted.length}
                  onClick={() => labelPrinter.print(unprinted, `labels-shipment-${shipment.id}-not-printed.pdf`)}
                >
                  Only labels not printed yet
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
            {next && (
              <Button leftSection={<IconPlayerTrackNext size={18} />} onClick={confirmAdvance} loading={fetcher.state !== "idle" && fetcher.formData?.get("intent") === "advance"}>
                Move to {next.staffLabel}
              </Button>
            )}
          </Group>
        </Group>
        <Stepper active={shipment.status === 4 ? 5 : shipment.status} size="sm" allowNextStepsSelect={false}>
          {STATUSES.map((s) => (
            <Stepper.Step key={s.value} label={s.staffLabel} description={s.value === 4 ? `At ${CITY[shipment.to].name} office` : undefined} />
          ))}
        </Stepper>
      </div>

      <Tabs defaultValue="orders" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="orders">Orders ({orders.length})</Tabs.Tab>
          <Tabs.Tab
            value="labels"
            leftSection={<IconPrinter size={16} />}
            rightSection={
              unprinted.length ? (
                <Badge size="sm" color="orange" variant="filled" className="num" aria-label={`${unprinted.length} not printed`}>
                  {unprinted.length}
                </Badge>
              ) : undefined
            }
          >
            Labels
          </Tabs.Tab>
          <Tabs.Tab value="message" leftSection={<IconMail size={16} />}>
            Email customers
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="orders" pt="md">
          {orders.length === 0 ? (
            <Empty title="No orders yet">
              <Anchor component={Link} to="/dashboard/new">
                Create an order
              </Anchor>{" "}
              on this route and it lands here.
            </Empty>
          ) : (
            <Stack gap="sm">
              <Group gap="sm" wrap="nowrap">
                <TextInput
                  flex={1}
                  maw={480}
                  leftSection={<IconSearch size={16} />}
                  placeholder="Name, phone, ref, contents or “box 12”"
                  aria-label="Search this shipment's orders"
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setQuery("");
                  }}
                  rightSection={query ? <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery("")} /> : null}
                  autoComplete="off"
                  spellCheck={false}
                />
                {searching && (
                  <Text fz="sm" className="muted num" style={{ whiteSpace: "nowrap" }} aria-live="polite">
                    {search.matches.length} of {orders.length}
                  </Text>
                )}
              </Group>
              {searching && search.fuzzy && search.matches.length > 0 && (
                <Text fz="sm" c="orange.8">
                  Nothing matches “{searchText}” exactly. These are close.
                </Text>
              )}
              {search.matches.length === 0 ? (
                <Empty title={`No orders match “${searchText}”`}>
                  {search.box !== null
                    ? `No order in this shipment has box ${search.box}. `
                    : "Try part of a name, the last digits of a phone, or a reference like 1426. "}
                  <Anchor component="button" type="button" onClick={() => setQuery("")}>
                    Clear the search
                  </Anchor>
                </Empty>
              ) : (
                <div className="surface" style={{ overflow: "hidden" }}>
                  <Table.ScrollContainer minWidth={960}>
                    <Table highlightOnHover>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Ref</Table.Th>
                          <Table.Th>Sender → receiver</Table.Th>
                          <Table.Th>Contents</Table.Th>
                          <Table.Th>{shipment.method === "air" ? "Boxes" : "Barrels"}</Table.Th>
                          <Table.Th>Labels</Table.Th>
                          <Table.Th>Amount</Table.Th>
                          <Table.Th>Paid</Table.Th>
                          <Table.Th>Picked up</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {search.matches.map(({ order: o, fields }) => {
                          const hint = matchHint(o, fields, search.box);
                          return (
                            <Table.Tr key={o.id}>
                              <Table.Td>
                                <Anchor component={Link} to={`/dashboard/orders/${o.id}`} fw={800} className="num">
                                  {referenceCode(o.id)}
                                </Anchor>
                              </Table.Td>
                              <Table.Td>
                                <Text fz="sm" fw={600}>
                                  {o.sender?.name || "—"}
                                </Text>
                                {o.sender?.phone && <CopyPhone phone={o.sender.phone} who={`sender ${o.sender.name}`} />}
                                <Text fz="xs" className="muted" mt={6}>
                                  to{" "}
                                  <Text span fz="sm" fw={600} c="var(--ink)">
                                    {o.receiver?.name || "—"}
                                  </Text>
                                </Text>
                                {o.receiver?.phone && <CopyPhone phone={o.receiver.phone} who={`receiver ${o.receiver.name}`} />}
                              </Table.Td>
                              <Table.Td maw={220}>
                                <Text fz="sm" truncate title={o.description}>
                                  {o.description}
                                </Text>
                                {hint && (
                                  <Text fz="xs" c="orange.8" truncate title={hint}>
                                    {hint}
                                  </Text>
                                )}
                              </Table.Td>
                              <Table.Td className="num">
                                {shipment.method === "air"
                                  ? `${o.packages} · ${o.totalWeight} kg`
                                  : `${o.small} S · ${o.large} L`}
                              </Table.Td>
                              <Table.Td>
                                <OrderLabelsBadge labels={labelsByOrder.get(o.id) ?? []} />
                              </Table.Td>
                              <Table.Td>
                                <Owed shipping={o.shipping} clearance={o.clearance} from={shipment.from} to={shipment.to} />
                              </Table.Td>
                              <Table.Td>
                                <ToggleCell orderId={o.id} intent="paid" value={o.paid} label={`Order ${o.id} paid`} />
                              </Table.Td>
                              <Table.Td>
                                <ToggleCell
                                  orderId={o.id}
                                  intent="received"
                                  value={o.received}
                                  label={`Order ${o.id} picked up`}
                                  disabled={shipment.status < 3}
                                />
                              </Table.Td>
                            </Table.Tr>
                          );
                        })}
                      </Table.Tbody>
                    </Table>
                  </Table.ScrollContainer>
                </div>
              )}
            </Stack>
          )}
        </Tabs.Panel>
        <Tabs.Panel value="labels" pt="md">
          <LabelsPanel shipmentId={shipment.id} orders={orders} labels={labels} printer={labelPrinter} />
        </Tabs.Panel>
        <Tabs.Panel value="message" pt="md">
          <MessageForm withEmail={withEmail} total={orders.length} />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}

const SHOWN_FIELDS: MatchField[] = ["ref", "sender", "senderPhone", "receiver", "receiverPhone", "contents"];

/** Why a row matched, when the reason isn't visible in the row itself. */
function matchHint(order: Order, fields: MatchField[], box: number | null) {
  if (box !== null) return `Has box ${box}`;
  if (fields.some((f) => SHOWN_FIELDS.includes(f))) return null;
  if (fields.includes("note")) return `Note: ${order.notes}`;
  if (fields.includes("email")) return "Email matches";
  return null;
}

type LabelFilter = "unprinted" | "printed" | "all";

/** Every label in the shipment, filterable by whether it has been printed. */
function LabelsPanel({
  shipmentId,
  orders,
  labels,
  printer,
}: {
  shipmentId: number;
  orders: Order[];
  labels: LabelWithPrints[];
  printer: ReturnType<typeof useLabelPrinter>;
}) {
  const unprinted = labels.filter((l) => !l.times).length;
  const [show, setShow] = useState<LabelFilter>(unprinted ? "unprinted" : "all");
  const shown = labels.filter((l) => (show === "all" ? true : show === "unprinted" ? !l.times : l.times > 0));
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const suffix = show === "all" ? "" : show === "unprinted" ? "-not-printed" : "-reprint";

  if (!labels.length) {
    return <Empty title="No labels yet">Labels appear here once the shipment has orders.</Empty>;
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" gap="sm">
        <SegmentedControl
          value={show}
          onChange={(v) => setShow(v as LabelFilter)}
          data={[
            { value: "unprinted", label: `Not printed (${unprinted})` },
            { value: "printed", label: `Printed (${labels.length - unprinted})` },
            { value: "all", label: `All (${labels.length})` },
          ]}
        />
        {shown.length > 0 && (
          <Button
            leftSection={<IconPrinter size={18} />}
            onClick={() => printer.print(shown, `labels-shipment-${shipmentId}${suffix}.pdf`)}
            loading={printer.busy}
          >
            Print {shown.length === labels.length ? "all " : ""}
            {shown.length} {shown.length === 1 ? "label" : "labels"}
          </Button>
        )}
      </Group>
      <Text fz="sm" className="muted">
        A label counts as printed each time its PDF is downloaded.
      </Text>
      {shown.length === 0 ? (
        <Empty title={show === "unprinted" ? "Every label has been printed" : "No labels printed yet"} />
      ) : (
        <div className="surface" style={{ overflow: "hidden" }}>
          <Table.ScrollContainer minWidth={640}>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Label</Table.Th>
                  <Table.Th>Order</Table.Th>
                  <Table.Th>Printed</Table.Th>
                  <Table.Th>Last printed</Table.Th>
                  <Table.Th aria-label="Print" />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {shown.map((l) => {
                  const order = orderById.get(l.orderId);
                  const name = l.kind === "box" ? `Box ${l.display}` : `Piece ${l.display}`;
                  return (
                    <Table.Tr key={`${l.orderId}:${l.number}`}>
                      <Table.Td fw={800} className="num">
                        {name}
                      </Table.Td>
                      <Table.Td>
                        <Anchor component={Link} to={`/dashboard/orders/${l.orderId}`} fw={800} className="num">
                          {referenceCode(l.orderId)}
                        </Anchor>
                        <Text fz="xs" className="muted">
                          to {order?.receiver?.name || "—"}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <LabelPrintBadge label={l} />
                      </Table.Td>
                      <Table.Td fz="sm" className="num muted">
                        {formatDate(l.lastPrintedAt, true)}
                      </Table.Td>
                      <Table.Td ta="right">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          onClick={() => printer.print([l], `label-${referenceCode(l.orderId)}-${l.kind}-${l.number}.pdf`)}
                          disabled={printer.busy}
                          aria-label={`Print the label for ${name.toLowerCase()} of order ${referenceCode(l.orderId)}`}
                          title={`Print ${name.toLowerCase()}`}
                        >
                          <IconPrinter size={16} />
                        </ActionIcon>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </div>
      )}
    </Stack>
  );
}

function ToggleCell({
  orderId,
  intent,
  value,
  label,
  disabled,
}: {
  orderId: number;
  intent: "paid" | "received";
  value: boolean;
  label: string;
  disabled?: boolean;
}) {
  const fetcher = useFetcher();
  const optimistic = fetcher.formData ? fetcher.formData.get("value") === "true" : value;
  return (
    <Switch
      aria-label={label}
      checked={optimistic}
      disabled={disabled}
      color={intent === "paid" ? "green" : "teal"}
      onChange={(e) =>
        fetcher.submit({ intent, order: orderId, value: String(e.currentTarget.checked) }, { method: "post" })
      }
    />
  );
}

function MessageForm({ withEmail, total }: { withEmail: number; total: number }) {
  const fetcher = useFetcher<typeof action>();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const error = fetcher.data && "error" in fetcher.data ? fetcher.data.error : undefined;
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && "messaged" in fetcher.data) {
      setSubject("");
      setMessage("");
    }
  }, [fetcher.state, fetcher.data]);

  return (
    <fetcher.Form method="post" className="surface" style={{ padding: 20, maxWidth: 680 }}>
      <input type="hidden" name="intent" value="message" />
      <Stack gap="md">
        <Text fz="sm" className="muted">
          Goes to the sender and receiver of {withEmail} of {total} orders. The others have no email on file.
        </Text>
        <TextInput name="subject" label="Subject" required value={subject} onChange={(e) => setSubject(e.currentTarget.value)} placeholder="Your shipment is delayed by two days" />
        <Textarea name="message" label="Message" required autosize minRows={5} value={message} onChange={(e) => setMessage(e.currentTarget.value)} error={error} />
        <Group>
          <Button type="submit" leftSection={<IconMail size={18} />} loading={fetcher.state !== "idle"} disabled={withEmail === 0}>
            Send to {withEmail} orders
          </Button>
        </Group>
      </Stack>
    </fetcher.Form>
  );
}
