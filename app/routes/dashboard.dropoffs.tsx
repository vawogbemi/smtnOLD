import { Badge, Button, Group, SegmentedControl, Stack, Text, TextInput } from "@mantine/core";
import { IconPrinter, IconScan } from "@tabler/icons-react";
import { useState } from "react";
import { Form, Link } from "react-router";
import { Empty, PageHeader } from "~/components/dash";
import { requireStaff } from "~/lib/auth.server";
import { cf } from "~/lib/context.server";
import { customerApp } from "~/lib/data/customer-app.server";
import { CITY, formatDate, referenceCode } from "~/lib/format";
import type { Route } from "./+types/dashboard.dropoffs";

export const meta: Route.MetaFunction = () => [{ title: "Drop-offs — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  return { dropoffs: await customerApp(cf.env.DB).recentDropoffs() };
}

export default function Dropoffs({ loaderData }: Route.ComponentProps) {
  const { dropoffs } = loaderData;
  const [filter, setFilter] = useState("waiting");
  const waiting = dropoffs.filter((d) => d.status === "waiting");
  const shown = filter === "waiting" ? waiting : dropoffs;

  return (
    <>
      <PageHeader
        title="Drop-offs"
        description="Forms customers filled in online before coming in. Scan their code, or type it here."
        actions={
          <Button component={Link} to="/dashboard/poster" target="_blank" variant="default" leftSection={<IconPrinter size={18} />}>
            Print QR poster
          </Button>
        }
      />
      <Stack gap="md">
        <Form method="get" action="/dashboard/new">
          <Group gap="sm" align="flex-end" wrap="nowrap" maw={420}>
            <TextInput
              name="dropoff"
              label="Drop-off code"
              placeholder="e.g. K7QM2X"
              autoComplete="off"
              autoCapitalize="characters"
              required
              style={{ flex: 1 }}
              leftSection={<IconScan size={16} />}
            />
            <Button type="submit">Open</Button>
          </Group>
        </Form>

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
          <Empty title={filter === "waiting" ? "No one is on the way" : "No drop-off forms yet"}>
            Customers fill these in at smtncargo.com/form. Print the QR poster for the counter.
          </Empty>
        ) : (
          <div className="surface" style={{ overflow: "hidden" }}>
            {shown.map((d) => (
              <Link
                key={d.code}
                to={d.status === "done" && d.orderId ? `/dashboard/orders/${d.orderId}` : `/dashboard/new?dropoff=${d.code}`}
                className="list-item"
                style={{ opacity: d.status === "waiting" ? 1 : 0.6 }}
              >
                <div className="row">
                  <Text fw={900} className="wide num" component="span">
                    {d.code}
                  </Text>
                  <Badge color={d.status === "waiting" ? "blue" : d.status === "done" ? "green" : "gray"} variant="light" size="sm">
                    {d.status === "waiting" ? "Waiting" : d.status === "done" ? `Order ${d.orderId ? referenceCode(d.orderId) : ""}` : "Cancelled"}
                  </Badge>
                </div>
                <Text fz="sm" fw={600} truncate>
                  {d.sender.name} → {d.receiver.name}
                </Text>
                <Text fz="xs" className="muted" truncate>
                  {CITY[d.from].code} → {CITY[d.to].code} ·{" "}
                  {d.method === "air" ? `${d.boxes} box${d.boxes === 1 ? "" : "es"}` : `${d.small + d.large} barrel${d.small + d.large === 1 ? "" : "s"}`} ·{" "}
                  {d.description} · {formatDate(d.createdAt, true)}
                </Text>
              </Link>
            ))}
          </div>
        )}
      </Stack>
    </>
  );
}
