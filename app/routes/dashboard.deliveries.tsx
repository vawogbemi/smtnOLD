import { Anchor, Badge, Button, CopyButton, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { IconCheck, IconCopy, IconPhone, IconRotate } from "@tabler/icons-react";
import { useState } from "react";
import { Link, useFetcher } from "react-router";
import { Empty, PageHeader } from "~/components/dash";
import { PaidBadge, StatusBadge } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import { CITY, formatDate, referenceCode } from "~/lib/format";
import type { DeliveryJob } from "~/lib/types";
import type { Route } from "./+types/dashboard.deliveries";

export const meta: Route.MetaFunction = () => [{ title: "Deliveries — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  const db = await getDb(request);
  return { jobs: await db.deliveryJobs() };
}

export async function action({ request }: Route.ActionArgs) {
  await requireStaff(request);
  const db = await getDb(request);
  const form = await request.formData();
  const id = Number(form.get("id"));
  if (!Number.isInteger(id) || id <= 0) throw new Response("Bad request", { status: 400 });
  await db.setDeliveryHandled(id, form.get("handled") === "true");
  return { ok: true };
}

export default function Deliveries({ loaderData }: Route.ComponentProps) {
  const { jobs } = loaderData;
  const open = jobs.filter((j) => !j.handled);
  const [filter, setFilter] = useState("open");
  const shown = filter === "open" ? open : filter === "done" ? jobs.filter((j) => j.handled) : jobs;

  return (
    <>
      <PageHeader
        title="Deliveries"
        description="Customers ask for delivery from their tracking page. Mark each one done once it's arranged."
      />
      {jobs.length === 0 ? (
        <Empty title="No delivery requests yet">
          When a customer taps “Request delivery” on their tracking page, it shows up here.
        </Empty>
      ) : (
        <Stack gap="md">
          <SegmentedControl
            value={filter}
            onChange={setFilter}
            style={{ alignSelf: "flex-start" }}
            data={[
              { value: "open", label: `To do (${open.length})` },
              { value: "done", label: "Done" },
              { value: "all", label: "All" },
            ]}
          />
          {shown.length === 0 ? (
            <Empty title={filter === "open" ? "All caught up" : "Nothing here"}>
              {filter === "open" ? "Every delivery request has been arranged." : "No finished deliveries yet."}
            </Empty>
          ) : (
            <div className="surface" style={{ overflow: "hidden" }}>
              {shown.map((job) => (
                <Job key={job.id} job={job} />
              ))}
            </div>
          )}
        </Stack>
      )}
    </>
  );
}

function Job({ job }: { job: DeliveryJob }) {
  const fetcher = useFetcher<typeof action>();
  const handled = fetcher.formData ? fetcher.formData.get("handled") === "true" : job.handled;
  const ready = job.status >= 4;

  return (
    <div className="delivery" data-done={handled || undefined}>
      <Stack gap={6} style={{ minWidth: 0, flex: 1 }}>
        <Group gap={8} wrap="wrap">
          <Anchor component={Link} to={`/dashboard/orders/${job.orderId}`} fw={900} className="wide num">
            {referenceCode(job.orderId)}
          </Anchor>
          <Badge variant="outline" color="dark" size="sm">
            {job.kind}
          </Badge>
          {job.received ? <Badge color="green" size="sm">Picked up</Badge> : <StatusBadge status={job.status} />}
          <PaidBadge paid={job.paid} />
        </Group>
        <Text fw={800} fz="lg" lh={1.2}>
          {job.receiverName || "No receiver name"}
          <Text span fz="sm" fw={500} className="muted">
            {" "}
            · {job.packages} package{job.packages === 1 ? "" : "s"} in {CITY[job.to].name}
          </Text>
        </Text>
        {job.address ? (
          <Group gap={6} wrap="nowrap" align="flex-start">
            <Text style={{ whiteSpace: "pre-wrap" }}>{job.address}</Text>
            <CopyButton value={job.address}>
              {({ copied, copy }) => (
                <Button variant="subtle" color="gray" size="compact-xs" onClick={copy} leftSection={copied ? <IconCheck size={14} /> : <IconCopy size={14} />}>
                  {copied ? "Copied" : "Copy"}
                </Button>
              )}
            </CopyButton>
          </Group>
        ) : (
          <Text className="muted">No address: they'll book the {job.kind} themselves.</Text>
        )}
        <Group gap="md">
          <Anchor href={`tel:${job.phone}`} className="num" fz="sm">
            <Group gap={4} wrap="nowrap" component="span">
              <IconPhone size={14} />
              {job.phone}
            </Group>
          </Anchor>
          {job.receiverPhone && job.receiverPhone !== job.phone && (
            <Text fz="sm" className="muted num">
              Receiver: {job.receiverPhone}
            </Text>
          )}
        </Group>
        {job.notes && (
          <Text fz="sm" className="delivery-note">
            {job.notes}
          </Text>
        )}
        <Text fz="xs" className="muted">
          Asked {formatDate(job.createdAt, true)}
          {!ready && !job.received && " · Not in the office yet"}
          {!job.paid && " · Collect the balance first"}
        </Text>
      </Stack>
      <fetcher.Form method="post">
        <input type="hidden" name="id" value={job.id} />
        <input type="hidden" name="handled" value={String(!handled)} />
        {handled ? (
          <Button type="submit" variant="default" leftSection={<IconRotate size={16} />}>
            Reopen
          </Button>
        ) : (
          <Button type="submit" leftSection={<IconCheck size={16} />}>
            Mark done
          </Button>
        )}
      </fetcher.Form>
    </div>
  );
}
