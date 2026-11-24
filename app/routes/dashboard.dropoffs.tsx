import { Anchor, Badge, Button, Group, Modal, SegmentedControl, Stack, Table, Text, Textarea } from "@mantine/core";
import { IconCheck, IconPhone, IconPrinter, IconX } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link, useFetcher } from "react-router";
import { Empty, PageHeader } from "~/components/dash";
import { requireStaff } from "~/lib/auth.server";
import { totalCharged } from "~/lib/boxes";
import { cf } from "~/lib/context.server";
import { customerApp, type Dropoff } from "~/lib/data/customer-app.server";
import { CITY, formatDate, referenceCode } from "~/lib/format";
import { chargeableWeight, formatMoney, quoteAir, quoteOcean } from "~/lib/pricing";
import type { Route } from "./+types/dashboard.dropoffs";

export const meta: Route.MetaFunction = () => [{ title: "Drop-off queue — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  return { dropoffs: await customerApp(cf.env.DB).recentDropoffs() };
}

export async function action({ request }: Route.ActionArgs) {
  await requireStaff(request);
  const form = await request.formData();
  const code = String(form.get("code") ?? "");
  if (form.get("intent") !== "decline" || !code) throw new Response("Bad request", { status: 400 });
  await customerApp(cf.env.DB).declineDropoff(code, String(form.get("reason") ?? "").trim().slice(0, 500));
  return { ok: true };
}

export default function DropoffQueue({ loaderData }: Route.ComponentProps) {
  const { dropoffs } = loaderData;
  const [filter, setFilter] = useState("waiting");
  const [declining, setDeclining] = useState<Dropoff | null>(null);
  const waiting = dropoffs.filter((d) => d.status === "waiting");
  const shown = filter === "waiting" ? waiting : dropoffs;

  return (
    <>
      <PageHeader
        title="Drop-off queue"
        description="Forms customers sent from smtncargo.com/form. Check the box sizes, then approve to create the order, or decline with a reason they'll see."
        actions={
          <Button component={Link} to="/dashboard/poster" target="_blank" variant="default" leftSection={<IconPrinter size={18} />}>
            Print poster
          </Button>
        }
      />
      <Stack gap="md">
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          style={{ alignSelf: "flex-start" }}
          data={[
            { value: "waiting", label: `Waiting (${waiting.length})` },
            { value: "all", label: "Last 2 weeks" },
          ]}
        />

        {shown.length === 0 ? (
          <Empty title={filter === "waiting" ? "Queue is empty" : "No drop-off forms yet"}>
            {filter === "waiting" ? "New forms from customers show up here." : "Customers fill these in at smtncargo.com/form."}
          </Empty>
        ) : (
          <div className="surface" style={{ overflow: "hidden" }}>
            {shown.map((d) => (
              <QueueItem key={d.code} d={d} onDecline={() => setDeclining(d)} />
            ))}
          </div>
        )}
      </Stack>
      <DeclineModal dropoff={declining} onClose={() => setDeclining(null)} />
    </>
  );
}

function QueueItem({ d, onDecline }: { d: Dropoff; onDecline: () => void }) {
  const air = d.method === "air";
  const kg = totalCharged(d.boxSizes);
  const quote = air ? quoteAir(d.from, d.to, kg) : quoteOcean(d.from, d.to, d.small, d.large);
  const waiting = d.status === "waiting";

  return (
    <div className="delivery" data-done={!waiting || undefined}>
      <Stack gap={6} style={{ minWidth: 0, flex: 1 }}>
        <Group gap={8} wrap="wrap">
          <Text fw={900} className="wide num" component="span">
            {d.code}
          </Text>
          <Badge variant="outline" color="dark" size="sm">
            {CITY[d.from].code} → {CITY[d.to].code} · {air ? "Air" : "Barrel"}
          </Badge>
          {d.status === "done" ? (
            <Badge color="green" size="sm">
              Approved{d.orderId ? ` · ${referenceCode(d.orderId)}` : ""}
            </Badge>
          ) : d.status === "declined" ? (
            <Badge color="red" variant="light" size="sm">
              Declined
            </Badge>
          ) : (
            <Badge color="blue" variant="light" size="sm">
              Waiting
            </Badge>
          )}
        </Group>
        <Text fw={800} fz="lg" lh={1.2}>
          {d.sender.name} → {d.receiver.name}
          <Text span fz="sm" fw={500} className="muted">
            {" "}
            · {d.description}
          </Text>
        </Text>
        <Group gap="md">
          <Anchor href={`tel:${d.sender.phone}`} className="num" fz="sm">
            <Group gap={4} wrap="nowrap" component="span">
              <IconPhone size={14} />
              {d.sender.phone}
            </Group>
          </Anchor>
          <Text fz="sm" className="muted num">
            Receiver: {d.receiver.phone}
          </Text>
        </Group>

        {air ? (
          <Table withRowBorders={false} verticalSpacing={2} horizontalSpacing={8} maw={420} fz="sm" className="num">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Box</Table.Th>
                <Table.Th>L × W × H (in)</Table.Th>
                <Table.Th>Weight</Table.Th>
                <Table.Th>Charged</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {d.boxSizes.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={4} className="muted">
                    {d.boxes} box{d.boxes === 1 ? "" : "es"}, no sizes given
                  </Table.Td>
                </Table.Tr>
              ) : (
                d.boxSizes.map((b, i) => (
                  <Table.Tr key={i}>
                    <Table.Td fw={800}>{i + 1}</Table.Td>
                    <Table.Td>
                      {b.length} × {b.width} × {b.height}
                    </Table.Td>
                    <Table.Td>{b.weight} kg</Table.Td>
                    <Table.Td fw={700}>{chargeableWeight(b)} kg</Table.Td>
                  </Table.Tr>
                ))
              )}
            </Table.Tbody>
          </Table>
        ) : (
          <Text fz="sm">
            {[d.small && `${d.small} small`, d.large && `${d.large} large`].filter(Boolean).join(" + ")} barrel{d.small + d.large === 1 ? "" : "s"}
          </Text>
        )}
        <Text fz="sm">
          List price{air && kg > 0 ? ` for ${kg} kg` : ""}:{" "}
          <b className="num">{quote.shipping > 0 ? formatMoney(quote.shipping, quote.currency) : "—"}</b>
        </Text>
        {d.notes && (
          <Text fz="sm" className="delivery-note">
            {d.notes}
          </Text>
        )}
        {d.status === "declined" && d.declineReason && (
          <Text fz="sm" c="red">
            Declined: {d.declineReason}
          </Text>
        )}
        <Text fz="xs" className="muted">
          Sent {formatDate(d.createdAt, true)}
          {d.reviewedAt && ` · Reviewed ${formatDate(d.reviewedAt, true)}`}
        </Text>
      </Stack>
      <Stack gap="xs" className="delivery-actions">
        {waiting ? (
          <>
            <Button component={Link} to={`/dashboard/new?dropoff=${d.code}`} leftSection={<IconCheck size={16} />}>
              Review and approve
            </Button>
            <Button variant="default" color="red" leftSection={<IconX size={16} />} onClick={onDecline}>
              Decline
            </Button>
          </>
        ) : d.status === "done" && d.orderId ? (
          <Button component={Link} to={`/dashboard/orders/${d.orderId}`} variant="default">
            Open order
          </Button>
        ) : null}
      </Stack>
    </div>
  );
}

function DeclineModal({ dropoff, onClose }: { dropoff: Dropoff | null; onClose: () => void }) {
  const fetcher = useFetcher<typeof action>();
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (dropoff) setReason("");
  }, [dropoff]);
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.ok) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data]);

  return (
    <Modal opened={!!dropoff} onClose={onClose} title={dropoff ? `Decline ${dropoff.code}?` : ""} centered>
      <fetcher.Form method="post">
        <input type="hidden" name="intent" value="decline" />
        <input type="hidden" name="code" value={dropoff?.code ?? ""} />
        <Stack gap="md">
          <Textarea
            name="reason"
            label="Reason"
            description={`${dropoff?.sender.name.split(" ")[0] ?? "The customer"} sees this in their account.`}
            placeholder="e.g. Box 2 is over the size limit. Split it into two boxes and send a new form."
            autosize
            minRows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.currentTarget.value)}
            required
            data-autofocus
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Keep in queue
            </Button>
            <Button type="submit" color="red" loading={fetcher.state !== "idle"} disabled={reason.trim().length < 3}>
              Decline
            </Button>
          </Group>
        </Stack>
      </fetcher.Form>
    </Modal>
  );
}
