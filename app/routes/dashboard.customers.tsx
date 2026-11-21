import { Badge, Stack, Text, TextInput } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { PageHeader } from "~/components/dash";
import { requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import { needsFixing } from "~/lib/format";
import type { Route } from "./+types/dashboard.customers";


export const meta: Route.MetaFunction = () => [{ title: "Customers — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  const db = await getDb(request);
  return { customers: await db.listCustomers() };
}

export default function Customers({ loaderData }: Route.ComponentProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const customers = loaderData.customers.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (digits.length >= 3 && c.phone.includes(digits)),
  );

  return (
    <>
      <PageHeader title="Customers" description={`${loaderData.customers.length} senders`} />
      <div className="split">
        <Stack gap="sm">
          <TextInput
            leftSection={<IconSearch size={16} />}
            placeholder="Name, phone or email"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            aria-label="Search customers"
          />
          <div className="surface" style={{ overflow: "hidden" }}>
            <div className="list-scroll">
              {customers.length === 0 && (
                <Text p="lg" className="muted">
                  Nobody matches “{query}”.
                </Text>
              )}
              {customers.map((c) => (
                <NavLink
                  key={c.id}
                  to={`/dashboard/customers/${c.id}`}
                  className={({ isActive }) => `list-item${isActive ? " active" : ""}`}
                  prefetch="intent"
                >
                  <div className="row">
                    <Text fw={700} component="span">
                      {c.name || "Unnamed"}
                    </Text>
                    {needsFixing(c) && (
                      <Badge color="dark" variant="outline" size="sm">
                        Check details
                      </Badge>
                    )}
                    {c.unpaid > 0 && (
                      <Badge color="red" variant="outline" size="sm">
                        {c.unpaid} unpaid
                      </Badge>
                    )}
                  </div>
                  <Text fz="xs" className="muted num" truncate>
                    {c.phone} · {c.orders} order{c.orders === 1 ? "" : "s"}
                  </Text>
                </NavLink>
              ))}
            </div>
          </div>
        </Stack>
        <div style={{ minWidth: 0 }}>
          <Outlet />
        </div>
      </div>
    </>
  );
}
