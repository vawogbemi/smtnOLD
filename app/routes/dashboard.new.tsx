import {
  ActionIcon,
  Anchor,
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  NumberInput,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Textarea,
  Title,
} from "@mantine/core";
import { IconArrowsExchange, IconPlus, IconTrash } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useEffect, useMemo, useState } from "react";
import { redirect, useFetcher, useNavigation, useSubmit } from "react-router";
import { PageHeader } from "~/components/dash";
import { PhoneField, RouteText } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { cf } from "~/lib/context.server";
import { customerApp } from "~/lib/data/customer-app.server";
import { getDb } from "~/lib/data/index.server";
import { settings } from "~/lib/env.server";
import { CITY, isPhone } from "~/lib/format";
import { sendLater } from "~/lib/mail/send.server";
import { orderConfirmation } from "~/lib/mail/templates";
import { validateOrder } from "~/lib/orders.server";
import {
  chargeableWeight,
  clearanceCurrency,
  formatMoney,
  quoteAir,
  quoteOcean,
  shippingCurrency,
  volumetricWeight,
} from "~/lib/pricing";
import type { BoxInput, City, Method } from "~/lib/types";
import type { Route } from "./+types/dashboard.new";
import type { loader as lookupLoader } from "./api.customer";

export const meta: Route.MetaFunction = () => [{ title: "New order — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  // Opened from the drop-off queue: start from what the customer sent.
  const code = new URL(request.url).searchParams.get("dropoff");
  if (!code) return { dropoff: null, dropoffError: null };
  const dropoff = await customerApp(cf.env.DB).dropoffByCode(code);
  if (!dropoff) return { dropoff: null, dropoffError: `No drop-off form with code ${code.toUpperCase()}.` };
  if (dropoff.status === "done" && dropoff.orderId) throw redirect(`/dashboard/orders/${dropoff.orderId}`);
  if (dropoff.status === "declined") return { dropoff: null, dropoffError: `Drop-off ${dropoff.code} was declined.` };
  if (dropoff.status !== "waiting") return { dropoff: null, dropoffError: `The customer cancelled drop-off ${dropoff.code}.` };
  return { dropoff, dropoffError: null };
}

export async function action({ request }: Route.ActionArgs) {
  await requireStaff(request);
  const hostname = new URL(request.url).hostname;
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "127.0.0.1" || hostname === "[::1]") {
    return { localWriteBlocked: true as const };
  }
  const body = (await request.json()) as Record<string, unknown>;
  const { input, errors } = validateOrder(body);
  if (!input) return { errors };

  const db = await getDb(request);
  const order = await db.createOrder(input);
  if (typeof body.dropoff === "string" && body.dropoff) {
    await customerApp(cf.env.DB).completeDropoff(body.dropoff, order.id);
  }
  const recipients = [input.sender.email, input.receiver.email].filter(Boolean);
  if (recipients.length) {
    sendLater(request, db, recipients, orderConfirmation(order, input.from, input.to, settings().appUrl));
  }
  throw redirect(`/dashboard/orders/${order.id}?created=1`);
}

const emptyBox = (): BoxInput => ({ length: 0, width: 0, height: 0, weight: 0 });

// Keyed by drop-off so opening another customer's code starts a fresh form.
export default function NewOrder(props: Route.ComponentProps) {
  return <NewOrderForm key={props.loaderData.dropoff?.code ?? "blank"} {...props} />;
}

function NewOrderForm({ loaderData, actionData }: Route.ComponentProps) {
  const { dropoff, dropoffError } = loaderData;
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  useEffect(() => {
    if (!actionData?.localWriteBlocked) return;
    notifications.show({
      color: "orange",
      title: "Use the live site",
      message: <Anchor href="https://smtncargo.com/dashboard/new" target="_blank" rel="noopener noreferrer">Open smtncargo.com to submit this order ↗</Anchor>,
      autoClose: 8000,
    });
  }, [actionData]);
  const errors = actionData?.errors ?? {};

  const [from, setFrom] = useState<City>(dropoff?.from ?? "toronto");
  const [to, setTo] = useState<City>(dropoff?.to ?? "lagos");
  const [method, setMethod] = useState<Method>(dropoff?.method ?? "air");
  const [sender, setSender] = useState(dropoff?.sender ?? { name: "", phone: "", email: "" });
  const [receiver, setReceiver] = useState(dropoff?.receiver ?? { name: "", phone: "", email: "" });
  const [description, setDescription] = useState(dropoff?.description ?? "");
  const [notes, setNotes] = useState(dropoff?.notes ?? "");
  const [boxes, setBoxes] = useState<BoxInput[]>(() =>
    dropoff?.method === "air" && dropoff.boxSizes.length
      ? dropoff.boxSizes.map((b) => ({ ...b }))
      : Array.from({ length: Math.max(1, dropoff?.method === "air" ? dropoff.boxes : 1) }, emptyBox),
  );
  const [barrels, setBarrels] = useState(dropoff?.method === "ocean" ? { small: dropoff.small, large: dropoff.large } : { small: 0, large: 1 });
  const [paid, setPaid] = useState(false);
  const [override, setOverride] = useState<{ shipping?: number; clearance?: number }>({});

  // Returning sender? Look them up as soon as the number is complete.
  const lookup = useFetcher<typeof lookupLoader>();
  useEffect(() => {
    if (isPhone(sender.phone)) lookup.load(`/api/customer?phone=${encodeURIComponent(sender.phone)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sender.phone]);
  const known = isPhone(sender.phone) ? lookup.data?.customer : null;
  useEffect(() => {
    if (known) setSender((s) => ({ ...s, name: known.name, email: s.email || known.email }));
  }, [known]);

  const totalKg = useMemo(() => boxes.reduce((sum, b) => sum + chargeableWeight(b), 0), [boxes]);
  const quote = method === "air" ? quoteAir(from, to, totalKg) : quoteOcean(from, to, barrels.small, barrels.large);
  const shipping = override.shipping ?? quote.shipping;
  const clearance = override.clearance ?? quote.clearance;

  const swap = () => {
    setFrom(to);
    setTo(from);
    if (to !== "toronto") setMethod("air");
    setOverride({});
  };

  const save = () =>
    submit(
      {
        from,
        to,
        method,
        sender,
        receiver,
        description,
        notes,
        boxes: boxes.map((b) => ({ ...b })),
        small: barrels.small,
        large: barrels.large,
        shipping,
        clearance,
        paid,
        dropoff: dropoff?.code ?? "",
      } as unknown as Record<string, string>,
      { method: "post", encType: "application/json" },
    );

  return (
    <>
      <PageHeader
        title={dropoff ? `Approve drop-off ${dropoff.code}` : "New order"}
        description="Orders join the open shipment on their route. Box numbers are assigned when you save."
      />
      {dropoff && (
        <Alert color="blue" variant="light" mb="lg" title="Sent by the customer">
          {dropoff.method === "air" ? "The box sizes and weights are theirs. " : ""}Check everything and the price, then approve. Approving creates the order and puts the
          reference number in their account.
        </Alert>
      )}
      {dropoffError && (
        <Alert color="red" mb="lg">
          {dropoffError}
        </Alert>
      )}
      {Object.keys(errors).length > 0 && (
        <Alert color="red" mb="lg" title="Check the highlighted fields">
          {Object.values(errors).filter(Boolean).slice(0, 3).join(" ")}
        </Alert>
      )}
      <div className="split" style={{ gridTemplateColumns: "1fr minmax(280px, 360px)" }}>
        <Stack gap="lg">
          <Section title="Route">
            <Group gap="md" align="flex-end" wrap="wrap">
              <SegmentedControl
                value={`${from}-${to}`}
                onChange={(v) => {
                  const [f, t] = v.split("-") as [City, City];
                  setFrom(f);
                  setTo(t);
                  if (f !== "toronto") setMethod("air");
                  setOverride({});
                }}
                data={[
                  { value: "toronto-lagos", label: "Toronto → Lagos" },
                  { value: "lagos-toronto", label: "Lagos → Toronto" },
                ]}
              />
              <ActionIcon variant="default" size="lg" onClick={swap} aria-label="Swap direction">
                <IconArrowsExchange size={18} />
              </ActionIcon>
              <SegmentedControl
                value={method}
                onChange={(v) => {
                  setMethod(v as Method);
                  setOverride({});
                }}
                data={[
                  { value: "air", label: "Air" },
                  { value: "ocean", label: "Barrel (sea)", disabled: from !== "toronto" },
                ]}
              />
            </Group>
          </Section>

          <Section title="Sender" aside={known ? <Badge color="teal">Returning customer · {lookup.data?.orders} orders</Badge> : null}>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <PhoneField
                label="Phone"
                required
                value={sender.phone}
                defaultCountry={from === "lagos" ? "+234" : "+1"}
                onChange={(phone) => setSender((s) => ({ ...s, phone }))}
                error={errors.senderPhone}
              />
              <TextInput label="Name" required value={sender.name} onChange={(e) => setSender({ ...sender, name: e.currentTarget.value })} error={errors.senderName} />
              <TextInput
                label="Email"
                type="email"
                description="We email the reference number and pickup notice here."
                value={sender.email}
                onChange={(e) => setSender({ ...sender, email: e.currentTarget.value })}
                error={errors.senderEmail}
              />
            </SimpleGrid>
          </Section>

          <Section title="Receiver">
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <TextInput label="Name" required value={receiver.name} onChange={(e) => setReceiver({ ...receiver, name: e.currentTarget.value })} error={errors.receiverName} />
              <PhoneField
                label="Phone"
                required
                value={receiver.phone}
                defaultCountry={to === "lagos" ? "+234" : "+1"}
                onChange={(phone) => setReceiver((r) => ({ ...r, phone }))}
                error={errors.receiverPhone}
              />
              <TextInput label="Email" type="email" value={receiver.email} onChange={(e) => setReceiver({ ...receiver, email: e.currentTarget.value })} error={errors.receiverEmail} />
            </SimpleGrid>
          </Section>

          <Section title="Contents">
            <Stack gap="md">
              <TextInput label="What's inside" required placeholder="Clothes, shoes, foodstuff" value={description} onChange={(e) => setDescription(e.currentTarget.value)} error={errors.description} />
              <Textarea label="Notes for staff" autosize minRows={2} value={notes} onChange={(e) => setNotes(e.currentTarget.value)} />
              {method === "air" ? (
                <Stack gap="xs">
                  <Table withRowBorders={false} verticalSpacing={4} horizontalSpacing={6}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Box</Table.Th>
                        <Table.Th>Length (in)</Table.Th>
                        <Table.Th>Width (in)</Table.Th>
                        <Table.Th>Height (in)</Table.Th>
                        <Table.Th>Weight (kg)</Table.Th>
                        <Table.Th>Charged</Table.Th>
                        <Table.Th />
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {boxes.map((box, i) => {
                        const vol = volumetricWeight(box.length, box.width, box.height);
                        const charged = chargeableWeight(box);
                        const set = (key: keyof BoxInput) => (v: number | string) => {
                          setOverride({});
                          setBoxes((list) => list.map((b, j) => (j === i ? { ...b, [key]: Number(v) || 0 } : b)));
                        };
                        return (
                          <Table.Tr key={i}>
                            <Table.Td fw={800} className="num">
                              {i + 1}
                            </Table.Td>
                            {(["length", "width", "height", "weight"] as const).map((key) => (
                              <Table.Td key={key}>
                                <NumberInput aria-label={`Box ${i + 1} ${key}`} min={0} max={500} hideControls value={box[key] || ""} onChange={set(key)} miw={70} />
                              </Table.Td>
                            ))}
                            <Table.Td>
                              <Text fw={800} className="num" title={vol > box.weight ? "Size weight is higher" : "Actual weight"}>
                                {charged} kg
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <ActionIcon variant="subtle" color="red" aria-label={`Remove box ${i + 1}`} disabled={boxes.length === 1} onClick={() => setBoxes((list) => list.filter((_, j) => j !== i))}>
                                <IconTrash size={16} />
                              </ActionIcon>
                            </Table.Td>
                          </Table.Tr>
                        );
                      })}
                    </Table.Tbody>
                  </Table>
                  {errors.boxes && (
                    <Text c="red" fz="sm">
                      {errors.boxes}
                    </Text>
                  )}
                  <Group>
                    <Button variant="light" leftSection={<IconPlus size={16} />} onClick={() => setBoxes((list) => [...list, emptyBox()])}>
                      Add box
                    </Button>
                    <Button variant="subtle" onClick={() => setBoxes((list) => [...list, { ...list[list.length - 1] }])}>
                      Copy last box
                    </Button>
                  </Group>
                </Stack>
              ) : (
                <SimpleGrid cols={2} maw={360}>
                  <NumberInput label="Small barrels" min={0} max={50} value={barrels.small} onChange={(v) => setBarrels((b) => ({ ...b, small: Number(v) || 0 }))} />
                  <NumberInput label="Large barrels" min={0} max={50} value={barrels.large} onChange={(v) => setBarrels((b) => ({ ...b, large: Number(v) || 0 }))} error={errors.barrels} />
                </SimpleGrid>
              )}
            </Stack>
          </Section>
        </Stack>

        <div style={{ position: "sticky", top: 20 }}>
          <div className="label">
            <div className="label-band">
              <span>Summary</span>
              <RouteText from={from} to={to} size="sm" />
            </div>
            <Stack p={18} gap="md">
              <Group justify="space-between">
                <Text className="muted">{method === "air" ? "Boxes" : "Barrels"}</Text>
                <Text fw={800} className="num">
                  {method === "air" ? boxes.length : barrels.small + barrels.large}
                </Text>
              </Group>
              {method === "air" && (
                <Group justify="space-between">
                  <Text className="muted">Charged weight</Text>
                  <Text fw={800} className="num">
                    {totalKg} kg
                  </Text>
                </Group>
              )}
              <NumberInput
                label={`Shipping (${shippingCurrency(from)}, paid in ${CITY[from].name})`}
                description={quote.detail}
                min={0}
                value={shipping}
                onChange={(v) => setOverride((o) => ({ ...o, shipping: Number(v) || 0 }))}
                prefix={from === "lagos" ? "₦" : "$"}
                thousandSeparator=","
                error={errors.shipping}
              />
              <NumberInput
                label={`Clearance (${clearanceCurrency(to)}, paid in ${CITY[to].name})`}
                min={0}
                value={clearance}
                onChange={(v) => setOverride((o) => ({ ...o, clearance: Number(v) || 0 }))}
                prefix={to === "lagos" ? "₦" : "$"}
                thousandSeparator=","
              />
              {(override.shipping !== undefined || override.clearance !== undefined) && (
                <Button variant="subtle" size="xs" onClick={() => setOverride({})}>
                  Use list price ({formatMoney(quote.shipping, quote.currency)})
                </Button>
              )}
              <Checkbox label="Paid at drop-off" checked={paid} onChange={(e) => setPaid(e.currentTarget.checked)} />
              <Button size="md" onClick={save} loading={busy}>
                {dropoff ? "Approve and create order" : "Create order"}
              </Button>
              <Text fz="xs" className="muted">
                {sender.email || receiver.email
                  ? "We'll email the reference number to the addresses above."
                  : "No email given, so no confirmation will be sent."}
              </Text>
            </Stack>
          </div>
        </div>
      </div>
    </>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="surface" style={{ padding: 20 }}>
      <Group justify="space-between" mb="md">
        <Title order={2} fz={18}>
          {title}
        </Title>
        {aside}
      </Group>
      {children}
    </section>
  );
}
