import { Group, ScrollArea, SegmentedControl, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { PageHeader } from "~/components/dash";
import { MethodIcon, RouteText, StatusBadge } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import { formatDate } from "~/lib/format";
import type { Route } from "./+types/dashboard.shipments";

export const meta: Route.MetaFunction = () => [{ title: "Shipments — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  const db = await getDb(request);
  return { shipments: await db.listShipments() };
}

export default function Shipments({ loaderData }: Route.ComponentProps) {
  const [filter, setFilter] = useState("active");
  const shipments = loaderData.shipments.filter((s) =>
    filter === "all" ? true : filter === "active" ? s.status < 4 : s.status === 4,
  );

  return (
    <>
      <PageHeader title="Shipments" description="New orders join the open shipment on their route." />
      <div className="split">
        <Stack gap="sm">
          <SegmentedControl
            value={filter}
            onChange={setFilter}
            data={[
              { value: "active", label: "Active" },
              { value: "done", label: "Delivered" },
              { value: "all", label: "All" },
            ]}
          />
          <div className="surface" style={{ overflow: "hidden" }}>
            <ScrollArea.Autosize mah="calc(100dvh - 240px)">
              {shipments.length === 0 && (
                <Text p="lg" className="muted">
                  No shipments here.
                </Text>
              )}
              {shipments.map((s) => (
                <NavLink
                  key={s.id}
                  to={`/dashboard/shipments/${s.id}`}
                  className={({ isActive }) => `list-item${isActive ? " active" : ""}`}
                  prefetch="intent"
                >
                  <Group justify="space-between" wrap="nowrap">
                    <Group gap={8} wrap="nowrap">
                      <MethodIcon method={s.method} size={16} />
                      <RouteText from={s.from} to={s.to} size="sm" />
                    </Group>
                    <StatusBadge status={s.status} />
                  </Group>
                  <Text fz="xs" className="muted" mt={4}>
                    Shipment {s.id} · {s.packages} packages · opened {formatDate(s.createdAt)}
                  </Text>
                </NavLink>
              ))}
            </ScrollArea.Autosize>
          </div>
        </Stack>
        <div style={{ minWidth: 0 }}>
          <Outlet />
        </div>
      </div>
    </>
  );
}
