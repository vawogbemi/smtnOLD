import { Badge, Group, ScrollArea, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { Empty, PageHeader } from "~/components/dash";
import { requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import { isDemo } from "~/lib/env.server";
import { formatDate } from "~/lib/format";
import type { Route } from "./+types/dashboard.outbox";

export const meta: Route.MetaFunction = () => [{ title: "Emails — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  const db = await getDb(request);
  return { emails: await db.emails(100), demo: isDemo(request) };
}

const STATUS_COLOR = { sent: "green", held: "amber", failed: "red" } as const;

export default function Outbox({ loaderData }: Route.ComponentProps) {
  const { emails, demo } = loaderData;
  const [selected, setSelected] = useState(emails[0]?.id);
  const email = emails.find((e) => e.id === selected);

  return (
    <>
      <PageHeader
        title="Emails"
        description={
          demo
            ? "Local development holds every email here instead of sending it."
            : "The last 100 emails the app sent to customers and staff."
        }
      />
      {emails.length === 0 ? (
        <Empty title="No emails yet">Order confirmations, pickup notices and messages appear here.</Empty>
      ) : (
        <div className="split">
          <div className="surface" style={{ overflow: "hidden" }}>
            <ScrollArea.Autosize mah="calc(100dvh - 200px)">
              {emails.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setSelected(e.id)}
                  className={`list-item${e.id === selected ? " active" : ""}`}
                  style={{ width: "100%", textAlign: "left", border: 0, background: "none", font: "inherit", color: "inherit", cursor: "pointer" }}
                >
                  <Group justify="space-between" wrap="nowrap">
                    <Text fw={700} fz="sm" truncate>
                      {e.subject}
                    </Text>
                    <Badge color={STATUS_COLOR[e.status]} size="sm">
                      {e.status}
                    </Badge>
                  </Group>
                  <Text fz="xs" className="muted" truncate>
                    {e.to} · {formatDate(e.createdAt, true)}
                  </Text>
                </button>
              ))}
            </ScrollArea.Autosize>
          </div>
          {email && (
            <Stack gap="sm">
              <div>
                <Text fw={800}>{email.subject}</Text>
                <Text fz="sm" className="muted">
                  To {email.to} · {formatDate(email.createdAt, true)}
                </Text>
                {email.error && (
                  <Text fz="sm" c="red">
                    {email.error}
                  </Text>
                )}
              </div>
              <iframe
                title={`Email: ${email.subject}`}
                srcDoc={email.html}
                sandbox=""
                style={{ width: "100%", height: "70dvh", border: "1px solid var(--line)", borderRadius: 14, background: "#fff" }}
              />
            </Stack>
          )}
        </div>
      )}
    </>
  );
}
