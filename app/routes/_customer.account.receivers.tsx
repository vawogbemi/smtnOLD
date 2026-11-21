import { ActionIcon, Button, Container, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { PhoneField } from "~/components/shipping";
import { requireCustomer } from "~/lib/customer-auth.server";
import { isEmail, isPhone } from "~/lib/format";
import type { Route } from "./+types/_customer.account.receivers";

export const meta: Route.MetaFunction = () => [{ title: "Receivers — SMTN Cargo" }];

export async function loader(args: Route.LoaderArgs) {
  const { app, userId } = await requireCustomer(args);
  return { receivers: await app.receivers(userId) };
}

export async function action(args: Route.ActionArgs) {
  const { app, userId } = await requireCustomer(args);
  const form = await args.request.formData();
  if (form.get("intent") === "delete") {
    await app.deleteReceiver(userId, Number(form.get("id")));
    return { ok: true };
  }
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const phone = String(form.get("phone") ?? "").trim().slice(0, 20);
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter their full name.";
  if (!isPhone(phone)) errors.phone = "Enter their full phone number.";
  if (email && !isEmail(email)) errors.email = "That email doesn't look right.";
  if (Object.keys(errors).length) return { errors };
  await app.saveReceiver(userId, { name, phone, email });
  return { saved: true };
}

export default function Receivers({ loaderData }: Route.ComponentProps) {
  const { receivers } = loaderData;
  const fetcher = useFetcher<typeof action>();
  const errors = fetcher.data && "errors" in fetcher.data ? fetcher.data.errors : undefined;
  const [phone, setPhone] = useState("");
  const [formKey, setFormKey] = useState(0);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && "saved" in fetcher.data) {
      setPhone("");
      setFormKey((k) => k + 1);
    }
  }, [fetcher.state, fetcher.data]);

  return (
    <Container size="sm" py={{ base: 28, sm: 56 }}>
      <Stack gap="xl">
        <div>
          <Title order={1} fz={{ base: 30, sm: 40 }}>
            Receivers
          </Title>
          <Text className="muted" mt={4}>
            People you send to. Pick them on the drop-off form instead of typing their details again.
          </Text>
        </div>

        <div className="surface" style={{ overflow: "hidden" }}>
          {receivers.length === 0 ? (
            <Text p="lg" className="muted">
              No one saved yet. Receivers you send to are saved automatically, or add one below.
            </Text>
          ) : (
            receivers.map((r) => (
              <Group key={r.id} justify="space-between" wrap="nowrap" className="list-item" style={{ cursor: "default" }}>
                <div style={{ minWidth: 0 }}>
                  <Text fw={700} truncate>
                    {r.name}
                  </Text>
                  <Text fz="sm" className="muted num" truncate>
                    {r.phone}
                    {r.email ? ` · ${r.email}` : ""}
                  </Text>
                </div>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={`Remove ${r.name}`}
                  onClick={() => fetcher.submit({ intent: "delete", id: String(r.id) }, { method: "post" })}
                >
                  <IconTrash size={18} />
                </ActionIcon>
              </Group>
            ))
          )}
        </div>

        <section>
          <Title order={2} fz={20} mb="sm">
            Add a receiver
          </Title>
          <fetcher.Form method="post" ref={form} key={formKey}>
            <input type="hidden" name="phone" value={phone} />
            <Stack gap="md">
              <TextInput name="name" label="Full name" required error={errors?.name} />
              <PhoneField label="Phone" required value={phone} defaultCountry="+234" onChange={setPhone} error={errors?.phone} />
              <TextInput name="email" label="Email (optional)" type="email" error={errors?.email} />
              <Group>
                <Button type="submit" loading={fetcher.state !== "idle" && fetcher.formData?.get("intent") !== "delete"}>
                  Save receiver
                </Button>
              </Group>
            </Stack>
          </fetcher.Form>
        </section>
      </Stack>
    </Container>
  );
}
