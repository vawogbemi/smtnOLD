import {
  Alert,
  Anchor,
  Badge,
  Button,
  Drawer,
  Group,
  Loader,
  Radio,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconAlertCircle, IconExternalLink, IconPrinter, IconTruckDelivery } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import type { CourierBooking, DeliveryJob } from "~/lib/types";
import type { loader as courierLoader, action as courierAction } from "~/routes/dashboard.deliveries.$id.courier";

export function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-CA", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** Tracking number, carrier and the Print label button, once a courier is booked. */
export function BookingSummary({ booking }: { booking: CourierBooking }) {
  // One label per box; several are stored space-separated.
  const labels = booking.labelUrl.split(/\s+/).filter(Boolean);
  return (
    <div className="booking">
      <Group gap={8} wrap="wrap">
        <IconTruckDelivery size={18} />
        <Text fw={800}>
          {booking.carrier}
          <Text span fw={500} className="muted">
            {" "}
            · {booking.service}
          </Text>
        </Text>
        {booking.test && (
          <Badge color="orange" variant="light" size="sm">
            Test label
          </Badge>
        )}
      </Group>
      <Group gap="md" wrap="wrap">
        {booking.trackingUrl ? (
          <Anchor href={booking.trackingUrl} target="_blank" rel="noreferrer" className="num" fw={700}>
            <Group gap={4} wrap="nowrap" component="span">
              {booking.trackingNumber || "Track"}
              <IconExternalLink size={14} />
            </Group>
          </Anchor>
        ) : (
          <Text className="num" fw={700}>
            {booking.trackingNumber}
          </Text>
        )}
        <Text fz="sm" className="muted num">
          {money(booking.cost, booking.currency)}
        </Text>
      </Group>
      {labels.length > 0 && (
        <Group gap="xs" wrap="wrap">
          {labels.map((href, i) => (
            <Button
              key={href}
              component="a"
              href={href}
              target="_blank"
              rel="noreferrer"
              size="xs"
              variant="default"
              leftSection={<IconPrinter size={14} />}
            >
              {labels.length > 1 ? `Print label ${i + 1}` : "Print label"}
            </Button>
          ))}
        </Group>
      )}
    </div>
  );
}

/** Slide-over to quote and book a courier for one delivery request. */
export function BookCourierDrawer({ job, opened, onClose }: { job: DeliveryJob; opened: boolean; onClose: () => void }) {
  const url = `/dashboard/deliveries/${job.id}/courier`;
  const setup = useFetcher<typeof courierLoader>();
  const quoting = useFetcher<typeof courierAction>();
  const buying = useFetcher<typeof courierAction>();
  const [picked, setPicked] = useState<string | null>(null);
  const [address, setAddress] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    if (opened && setup.state === "idle" && !setup.data) setup.load(url);
  }, [opened, setup, url]);
  useEffect(() => {
    if (setup.data && !address) setAddress({ ...setup.data.address });
  }, [setup.data, address]);

  const quoteData = quoting.data && "quotes" in quoting.data ? quoting.data : null;
  const quoteError = quoting.data && "error" in quoting.data ? quoting.data.error : null;
  const booked = buying.data && "booking" in buying.data ? buying.data.booking : null;
  const buyError = buying.data && "error" in buying.data ? buying.data.error : null;
  const quotes = quoteData?.quotes ?? [];
  const chosen = quotes.find((q) => key(q) === picked) ?? null;
  const lagos = job.to === "lagos";

  const edit = (name: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.currentTarget.value;
    setAddress((a) => ({ ...a, [name]: value }));
    setPicked(null);
  };

  function submit(intent: "quote" | "buy") {
    if (!address) return;
    const form = new FormData();
    for (const [k, v] of Object.entries(address)) form.set(k, v);
    form.set("intent", intent);
    if (intent === "buy" && chosen) {
      form.set("provider", chosen.provider);
      form.set("rateId", chosen.rateId);
      buying.submit(form, { method: "post", action: url });
    } else {
      setPicked(null);
      quoting.submit(form, { method: "post", action: url });
    }
  }

  return (
    <Drawer opened={opened} onClose={onClose} position="right" size="md" title={
        <Text fw={900} fz="xl">
          Book a courier
        </Text>
      }>
      {!setup.data || !address ? (
        <Group justify="center" py="xl">
          <Loader size="sm" />
        </Group>
      ) : booked ? (
        <Stack gap="md">
          <Alert color="green" title="Courier booked">
            The tracking number is saved and the request is marked done. Print the label and stick it on the box.
          </Alert>
          <BookingSummary booking={{ ...booked, bookedAt: new Date().toISOString() }} />
          <Button variant="default" onClick={onClose}>
            Close
          </Button>
        </Stack>
      ) : (
        <Stack gap="lg">
          {!job.paid && (
            <Alert color="red" icon={<IconAlertCircle size={18} />}>
              This order isn't paid yet. Collect the balance before booking.
            </Alert>
          )}
          {setup.data.notes.map((note) => (
            <Alert key={note} color="orange" icon={<IconAlertCircle size={18} />}>
              {note}
            </Alert>
          ))}
          {setup.data.providers.length === 0 ? (
            setup.data.notes.length === 0 && (
            <Alert color="gray" title="No courier account yet">
              {lagos
                ? "Courier booking isn't set up for Lagos yet. Arrange this one by phone, then mark it done."
                : "Add the Shippo key to get quotes for Toronto deliveries."}
            </Alert>
            )
          ) : (
            setup.data.providers.some((p) => p.test) && (
              <Text fz="sm" className="muted">
                Test mode: labels are free and nothing gets picked up.
              </Text>
            )
          )}

          <Stack gap="xs">
            <Text fw={800}>Deliver to</Text>
            {job.address ? (
              <Text fz="sm" className="muted" style={{ whiteSpace: "pre-wrap" }}>
                Delivery address from request: {job.address}
              </Text>
            ) : (
              <Text fz="sm" className="muted">Enter the delivery destination to get courier quotes.</Text>
            )}
            <SimpleGrid cols={2} spacing="sm">
              <TextInput label="Name" value={address.name} onChange={edit("name")} required />
              <TextInput label="Phone" value={address.phone} onChange={edit("phone")} required />
            </SimpleGrid>
            <TextInput label="Street" value={address.street1} onChange={edit("street1")} required />
            <TextInput
              label={lagos ? "Area, landmark" : "Unit, buzzer"}
              value={address.street2}
              onChange={edit("street2")}
            />
            <SimpleGrid cols={lagos ? 2 : 3} spacing="sm">
              <TextInput label="City" value={address.city} onChange={edit("city")} required />
              <TextInput label={lagos ? "State" : "Province"} value={address.state} onChange={edit("state")} required />
              {!lagos && (
                <TextInput label="Postal code" value={address.zip} onChange={edit("zip")} required />
              )}
            </SimpleGrid>
            <TextInput
              label="Email"
              description="Optional. Some couriers send tracking updates here."
              value={address.email}
              onChange={edit("email")}
            />
          </Stack>

          <Stack gap={4}>
            <Text fw={800}>Boxes</Text>
            {setup.data.parcels.map((p, i) => (
              <Text key={i} fz="sm" className="num">
                Box {i + 1}: {p.length} × {p.width} × {p.height} in, {p.weight} kg
              </Text>
            ))}
            {setup.data.parcelProblem && (
              <Alert color="red" icon={<IconAlertCircle size={18} />}>
                {setup.data.parcelProblem}
              </Alert>
            )}
          </Stack>

          <Button
            onClick={() => submit("quote")}
            loading={quoting.state !== "idle"}
            disabled={setup.data.providers.length === 0 || !!setup.data.parcelProblem}
            variant={quotes.length ? "default" : "filled"}
          >
            {quotes.length ? "Refresh quotes" : "Get quotes"}
          </Button>

          {quoteError && <Alert color="red">{quoteError}</Alert>}
          {quoteData?.problems?.map((p) => (
            <Alert key={p} color="orange" icon={<IconAlertCircle size={18} />}>
              {p}
            </Alert>
          ))}

          {quotes.length > 0 && (
            <Radio.Group value={picked} onChange={setPicked} label="Pick a courier">
              <Stack gap="xs" mt="xs">
                {quotes.map((q) => (
                  <Radio.Card key={key(q)} value={key(q)} className="quote" radius="md">
                    <Group wrap="nowrap" align="flex-start">
                      <Radio.Indicator mt={3} />
                      <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
                        <Text fw={700}>{q.carrier}</Text>
                        <Text fz="sm" className="muted">
                          {q.service}
                          {q.days ? ` · ${q.days} day${q.days === 1 ? "" : "s"}` : ""}
                          {setup.data!.providers.length > 1 ? ` · via ${providerName(q.provider)}` : ""}
                        </Text>
                      </Stack>
                      <Text fw={800} className="num">
                        {money(q.amount, q.currency)}
                      </Text>
                    </Group>
                  </Radio.Card>
                ))}
              </Stack>
            </Radio.Group>
          )}

          {buyError && <Alert color="red">{buyError}</Alert>}
          {quotes.length > 0 && (
            <Button
              onClick={() => submit("buy")}
              disabled={!chosen}
              loading={buying.state !== "idle"}
              leftSection={<IconTruckDelivery size={16} />}
            >
              {chosen ? `Book ${chosen.carrier} for ${money(chosen.amount, chosen.currency)}` : "Pick a courier to book"}
            </Button>
          )}
        </Stack>
      )}
    </Drawer>
  );
}

const key = (q: { provider: string; rateId: string }) => `${q.provider}:${q.rateId}`;

const providerName = (id: string) =>
  ({ shippo: "Shippo", easypost: "EasyPost", demo: "Demo" })[id] ?? id;
