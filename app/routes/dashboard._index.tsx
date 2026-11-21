import { Anchor, Button, Group, SimpleGrid, Stack, Table, Text, Tooltip } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { Link, useNavigate } from "react-router";
import { Owed, PageHeader, Stat } from "~/components/dash";
import { PaidBadge, RouteText, StatusBadge } from "~/components/shipping";
import { requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import { STATUSES, formatDate, referenceCode } from "~/lib/format";
import { formatMoney } from "~/lib/pricing";
import type { Route } from "./+types/dashboard._index";

export const meta: Route.MetaFunction = () => [{ title: "Overview — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireStaff(request);
  const db = await getDb(request);
  const [stats, recent] = await Promise.all([db.stats(), db.recentOrders(8)]);
  return { stats, recent, firstName: user.name.split(" ")[0] };
}

const PIPE_COLORS = ["#9AA9BC", "#5468D4", "#F2A900", "#1766D1", "#12A594"];

export default function Overview({ loaderData }: Route.ComponentProps) {
  const { stats, recent, firstName } = loaderData;
  const navigate = useNavigate();
  const total = Object.values(stats.pipeline).reduce((a, b) => a + b, 0) || 1;

  return (
    <>
      <PageHeader
        title={`Good to see you, ${firstName}`}
        description="Where every shipment stands right now."
        actions={
          <Button component={Link} to="/dashboard/new" leftSection={<IconPlus size={18} />}>
            New order
          </Button>
        }
      />

      <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md" mb="xl">
        <Stat label="Open shipments" value={stats.openShipments} hint="Not yet arrived" />
        <Stat label="Boxes in the air or at sea" value={stats.inTransitPackages} />
        <Stat label="Waiting for pickup" value={stats.awaitingPickup} hint="Arrived, not collected" />
        <Stat
          label="Unpaid orders"
          value={stats.unpaid.count}
          hint={`${formatMoney(stats.unpaid.cad, "CAD")} · ${formatMoney(stats.unpaid.ngn, "NGN")}`}
        />
      </SimpleGrid>

      <div className="surface" style={{ padding: 20, marginBottom: 24 }}>
        <Group justify="space-between" mb="sm">
          <Text fw={800}>Shipments by stage</Text>
          <Anchor component={Link} to="/dashboard/shipments" fz="sm">
            All shipments
          </Anchor>
        </Group>
        <div className="pipeline" role="img" aria-label="Shipments by stage">
          {STATUSES.map((s) => (
            <Tooltip key={s.value} label={`${s.staffLabel}: ${stats.pipeline[s.value]}`}>
              <div style={{ width: `${(stats.pipeline[s.value] / total) * 100}%`, background: PIPE_COLORS[s.value] }} />
            </Tooltip>
          ))}
        </div>
        <Group gap="lg" mt="sm">
          {STATUSES.map((s) => (
            <Group key={s.value} gap={6}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: PIPE_COLORS[s.value] }} />
              <Text fz="sm">
                {s.staffLabel} <strong className="num">{stats.pipeline[s.value]}</strong>
              </Text>
            </Group>
          ))}
        </Group>
      </div>

      <div className="surface" style={{ overflow: "hidden" }}>
        <Group justify="space-between" p="md" pb={0}>
          <Text fw={800}>Latest orders</Text>
          <Text fz="sm" className="muted">
            {stats.ordersThisMonth} this month
          </Text>
        </Group>
        <Table.ScrollContainer minWidth={720}>
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Ref</Table.Th>
                <Table.Th>Sender</Table.Th>
                <Table.Th>Route</Table.Th>
                <Table.Th>Stage</Table.Th>
                <Table.Th>Amount</Table.Th>
                <Table.Th>Payment</Table.Th>
                <Table.Th>Created</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {recent.map((o) => (
                <Table.Tr key={o.id} className="row-link" onClick={() => navigate(`/dashboard/orders/${o.id}`)}>
                  <Table.Td>
                    <Anchor component={Link} to={`/dashboard/orders/${o.id}`} fw={800} className="num" onClick={(e) => e.stopPropagation()}>
                      {referenceCode(o.id)}
                    </Anchor>
                  </Table.Td>
                  <Table.Td>
                    <Stack gap={0}>
                      <Text fz="sm" fw={600}>
                        {o.sender?.name ?? "—"}
                      </Text>
                      <Text fz="xs" className="muted">
                        to {o.receiver?.name ?? "—"}
                      </Text>
                    </Stack>
                  </Table.Td>
                  <Table.Td>{o.shipment && <RouteText from={o.shipment.from} to={o.shipment.to} size="sm" />}</Table.Td>
                  <Table.Td>{o.shipment && <StatusBadge status={o.shipment.status} />}</Table.Td>
                  <Table.Td>
                    {o.shipment && <Owed shipping={o.shipping} clearance={o.clearance} from={o.shipment.from} to={o.shipment.to} />}
                  </Table.Td>
                  <Table.Td>
                    <PaidBadge paid={o.paid} />
                  </Table.Td>
                  <Table.Td>
                    <Text fz="sm" className="muted">
                      {formatDate(o.createdAt)}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </div>
    </>
  );
}
