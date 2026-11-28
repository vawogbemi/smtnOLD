import { ActionIcon, Anchor, Avatar, Badge, Group, Kbd, Stack, Text, UnstyledButton } from "@mantine/core";
import { Spotlight, spotlight, type SpotlightActionData } from "@mantine/spotlight";
import {
  IconClipboardList,
  IconFileImport,
  IconHome,
  IconLogout,
  IconMail,
  IconPackages,
  IconPlus,
  IconSearch,
  IconTruck,
  IconTruckDelivery,
  IconUsers,
} from "@tabler/icons-react";
import { Form, NavLink, Outlet, useNavigate } from "react-router";
import { requireStaff } from "~/lib/auth.server";
import { cf } from "~/lib/context.server";
import { customerApp } from "~/lib/data/customer-app.server";
import { getDb } from "~/lib/data/index.server";
import { isDemo, isLocalRequest } from "~/lib/env.server";
import { CITY, referenceCode } from "~/lib/format";
import { HelpGuide } from "~/components/help-guide";
import type { Route } from "./+types/dashboard";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireStaff(request);
  const db = await getDb(request);
  const [customers, orders, openDeliveries, waitingDropoffs] = await Promise.all([
    db.listCustomers(),
    db.recentOrders(200),
    db.openDeliveryCount(),
    customerApp(cf.env.DB).waitingCount(),
  ]);
  return {
    user,
    local: isLocalRequest(request),
    demo: isDemo(request),
    openDeliveries,
    waitingDropoffs,
    search: {
      customers: customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
      orders: orders.map((o) => ({
        id: o.id,
        sender: o.sender?.name ?? "",
        receiver: o.receiver?.name ?? "",
        route: o.shipment ? `${CITY[o.shipment.from].code} → ${CITY[o.shipment.to].code}` : "",
      })),
    },
  };
}

const NAV = [
  { to: "/dashboard", label: "Overview", icon: IconHome, end: true },
  { to: "/dashboard/new", label: "New order", icon: IconPlus },
  { to: "/dashboard/shipments", label: "Shipments", icon: IconTruck },
  { to: "/dashboard/customers", label: "Customers", icon: IconUsers },
  { to: "/dashboard/deliveries", label: "Deliveries", icon: IconTruckDelivery },
  { to: "/dashboard/dropoffs", label: "Drop-offs", icon: IconClipboardList },
  { to: "/dashboard/import", label: "Import", icon: IconFileImport },
  { to: "/dashboard/outbox", label: "Emails", icon: IconMail },
];

export default function DashboardLayout({ loaderData }: Route.ComponentProps) {
  const { user, local, demo, search, openDeliveries, waitingDropoffs } = loaderData;
  const counts: Record<string, number> = { "/dashboard/deliveries": openDeliveries, "/dashboard/dropoffs": waitingDropoffs };
  const navigate = useNavigate();

  const actions: SpotlightActionData[] = [
    ...NAV.map((item) => ({
      id: item.to,
      label: item.label,
      leftSection: <item.icon size={18} />,
      onClick: () => navigate(item.to),
    })),
    ...search.orders.map((o) => ({
      id: `order-${o.id}`,
      label: `Order ${referenceCode(o.id)}`,
      description: `${o.sender} → ${o.receiver} · ${o.route}`,
      keywords: [String(o.id), o.sender, o.receiver],
      leftSection: <IconPackages size={18} />,
      onClick: () => navigate(`/dashboard/orders/${o.id}`),
    })),
    ...search.customers.map((c) => ({
      id: `customer-${c.id}`,
      label: c.name || c.phone,
      description: c.phone,
      keywords: [c.phone],
      leftSection: <IconUsers size={18} />,
      onClick: () => navigate(`/dashboard/customers/${c.id}`),
    })),
  ];

  return (
    <>
      {local && (
        <div className="local-ribbon" role="status">
          <strong>LOCAL TEST ONLY</strong>
          <span>Saved changes stay on this computer and are not sent to the live database.</span>
          {demo && <span>Demo emails are held.</span>}
          <Anchor href="https://www.smtncargo.com/dashboard" target="_blank" rel="noopener noreferrer">
            Open live dashboard ↗
          </Anchor>
        </div>
      )}
      <div className="dash">
        <aside className="dash-side">
          <Group gap={10} px={8} mb={18}>
            <img src="/logo.png" alt="" width={40} height={40} style={{ background: "#fff", borderRadius: 8 }} />
            <div>
              <Text fw={800} c="white" lh={1.1}>
                SMTN Cargo
              </Text>
              <Text fz="xs" c="#9a9a9a">
                Operations
              </Text>
            </div>
          </Group>
          <UnstyledButton
            onClick={() => spotlight.open()}
            px={12}
            py={9}
            mb={10}
            style={{ borderRadius: 9, background: "rgba(255,255,255,0.08)", color: "#b3b3b3" }}
          >
            <Group justify="space-between" wrap="nowrap">
              <Group gap={8} wrap="nowrap">
                <IconSearch size={16} />
                <Text fz="sm">Find anything</Text>
              </Group>
              <Kbd size="xs">⌘K</Kbd>
            </Group>
          </UnstyledButton>
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              prefetch="intent"
              className={({ isActive }) => `nav${isActive ? " active" : ""}`}
            >
              <item.icon size={19} stroke={1.8} />
              {item.label}
              {(counts[item.to] ?? 0) > 0 && (
                <Badge size="sm" circle variant="white" color="blue" ml="auto" aria-label={`${counts[item.to]} waiting`}>
                  {counts[item.to]}
                </Badge>
              )}
            </NavLink>
          ))}
          <Stack mt="auto" gap={8} px={8}>
            <Group gap={10} wrap="nowrap">
              <Avatar name={user.name} size={32} color="smtn" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <Text fz="sm" c="white" fw={600} truncate>
                  {user.name}
                </Text>
                <Text fz="xs" c="#9a9a9a" truncate>
                  Signed in
                </Text>
              </div>
              <Form method="post" action="/logout">
                <ActionIcon type="submit" variant="subtle" color="gray.4" aria-label="Sign out">
                  <IconLogout size={18} />
                </ActionIcon>
              </Form>
            </Group>
          </Stack>
        </aside>
        <main className="dash-main">
          <Outlet />
        </main>
        <nav className="dash-bar" aria-label="Dashboard">
          {NAV.slice(0, 5).map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "active" : "")}>
              <item.icon size={20} />
              {item.label.replace("New order", "New")}
            </NavLink>
          ))}
        </nav>
      </div>
      <Spotlight
        actions={actions}
        shortcut={["mod + K", "/"]}
        nothingFound="No orders or customers match."
        highlightQuery
        limit={8}
        searchProps={{ leftSection: <IconSearch size={18} />, placeholder: "Order number, name or phone" }}
      />
      <HelpGuide />
    </>
  );
}
