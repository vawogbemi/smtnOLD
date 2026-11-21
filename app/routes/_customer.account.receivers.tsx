import { ActionIcon, Button, Drawer, Modal, Stack, Text, TextInput } from "@mantine/core";
import { useDisclosure, useMediaQuery } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useState } from "react";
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
  const [adding, add] = useDisclosure(false);
  const isPhone = useMediaQuery("(max-width: 767px)");
  const saving = fetcher.state !== "idle" && fetcher.formData?.get("intent") !== "delete";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && "saved" in fetcher.data) {
      setPhone("");
      add.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data]);

  return (
    <div className="cust-narrow">
      <h1 className="cust-h1">Receivers</h1>
      <p className="cust-lead">People you send to. Pick them on the drop-off form instead of typing everything again.</p>

      <section className="cust-section" style={{ marginTop: 24 }}>
        {receivers.length === 0 ? (
          <div className="empty-card">
            <strong>No one saved yet</strong>
            <p>Everyone you send to is saved here automatically. You can also add someone now.</p>
          </div>
        ) : (
          receivers.map((r) => (
            <div key={r.id} className="person">
              <span className="person-initials" aria-hidden>
                {r.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("")}
              </span>
              <div className="person-text">
                <strong>{r.name}</strong>
                <span className="num">
                  {r.phone}
                  {r.email ? ` · ${r.email}` : ""}
                </span>
              </div>
              <ActionIcon
                variant="subtle"
                color="gray"
                size="lg"
                aria-label={`Remove ${r.name}`}
                onClick={() =>
                  modals.openConfirmModal({
                    title: `Remove ${r.name}?`,
                    children: <Text fz="sm">They won't show up on your drop-off form any more.</Text>,
                    labels: { confirm: "Remove", cancel: "Keep" },
                    confirmProps: { color: "red" },
                    onConfirm: () => fetcher.submit({ intent: "delete", id: String(r.id) }, { method: "post" }),
                  })
                }
              >
                <IconTrash size={18} />
              </ActionIcon>
            </div>
          ))
        )}
        <Button mt="lg" size="md" variant="light" leftSection={<IconPlus size={18} />} onClick={add.open}>
          Add a receiver
        </Button>
      </section>

      {isPhone ? (
        <Drawer
          opened={adding}
          onClose={add.close}
          position="bottom"
          title="Add a receiver"
          radius="18px 18px 0 0"
          styles={{ content: { height: "auto", maxHeight: "92dvh", flex: "1 1 100%", width: "100%" }, title: { fontWeight: 800, fontSize: 18 } }}
        >
        <fetcher.Form method="post">
          <input type="hidden" name="phone" value={phone} />
          <Stack gap="md" pb="md" className="cust-form">
            <TextInput name="name" label="Full name" description="As on their ID" inputWrapperOrder={["label", "input", "description", "error"]} error={errors?.name} data-autofocus />
            <PhoneField label="Phone" value={phone} defaultCountry="+234" onChange={setPhone} error={errors?.phone} />
            <TextInput name="email" label="Email (optional)" type="email" inputMode="email" error={errors?.email} />
            <Button type="submit" size="lg" loading={saving}>
              Save receiver
            </Button>
          </Stack>
        </fetcher.Form>
        </Drawer>
      ) : (
        <Modal opened={adding} onClose={add.close} title="Add a receiver" centered radius={18} size={440} styles={{ title: { fontWeight: 800, fontSize: 18 } }}>
        <fetcher.Form method="post">
          <input type="hidden" name="phone" value={phone} />
          <Stack gap="md" pb="md" className="cust-form">
            <TextInput name="name" label="Full name" description="As on their ID" inputWrapperOrder={["label", "input", "description", "error"]} error={errors?.name} data-autofocus />
            <PhoneField label="Phone" value={phone} defaultCountry="+234" onChange={setPhone} error={errors?.phone} />
            <TextInput name="email" label="Email (optional)" type="email" inputMode="email" error={errors?.email} />
            <Button type="submit" size="lg" loading={saving}>
              Save receiver
            </Button>
          </Stack>
        </fetcher.Form>
        </Modal>
      )}
    </div>
  );
}
