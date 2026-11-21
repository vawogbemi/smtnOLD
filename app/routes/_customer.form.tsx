import {
  Alert,
  Button,
  Chip,
  Container,
  Group,
  NumberInput,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from "@mantine/core";
import { IconPlane, IconBarrel } from "@tabler/icons-react";
import { useState } from "react";
import { Form, redirect, useNavigation } from "react-router";
import { PhoneField } from "~/components/shipping";
import { requireCustomer } from "~/lib/customer-auth.server";
import type { DropoffInput } from "~/lib/data/customer-app.server";
import { CITY, isEmail, isPhone } from "~/lib/format";
import type { City, Method } from "~/lib/types";
import type { Route } from "./+types/_customer.form";

export const meta: Route.MetaFunction = () => [
  { title: "Drop-off form — SMTN Cargo" },
  { name: "robots", content: "noindex" },
];

export async function loader(args: Route.LoaderArgs) {
  const { account, app, userId } = await requireCustomer(args);
  return { account, receivers: await app.receivers(userId) };
}

const LANES: { value: string; from: City; to: City; method: Method; label: string; hint: string }[] = [
  { value: "toronto-lagos-air", from: "toronto", to: "lagos", method: "air", label: "Toronto → Lagos by air", hint: "Boxes. About 2 weeks." },
  { value: "toronto-lagos-ocean", from: "toronto", to: "lagos", method: "ocean", label: "Toronto → Lagos by sea", hint: "Barrels. About 8 weeks." },
  { value: "lagos-toronto-air", from: "lagos", to: "toronto", method: "air", label: "Lagos → Toronto by air", hint: "Boxes. About 2 weeks." },
];

export async function action(args: Route.ActionArgs) {
  const { userId, app } = await requireCustomer(args);
  const form = await args.request.formData();
  const text = (key: string, max = 200) => String(form.get(key) ?? "").trim().slice(0, max);
  const count = (key: string) => Math.min(50, Math.max(0, Math.round(Number(form.get(key)) || 0)));

  const lane = LANES.find((l) => l.value === text("lane")) ?? LANES[0];
  const input: DropoffInput = {
    from: lane.from,
    to: lane.to,
    method: lane.method,
    sender: { name: text("senderName", 120), phone: text("senderPhone", 20), email: text("senderEmail").toLowerCase() },
    receiver: { name: text("receiverName", 120), phone: text("receiverPhone", 20), email: text("receiverEmail").toLowerCase() },
    description: text("description", 300),
    boxes: lane.method === "air" ? count("boxes") : 0,
    small: lane.method === "ocean" ? count("small") : 0,
    large: lane.method === "ocean" ? count("large") : 0,
    notes: text("notes", 1000),
  };

  const errors: Record<string, string> = {};
  if (input.sender.name.length < 2) errors.senderName = "Enter your full name.";
  if (!isPhone(input.sender.phone)) errors.senderPhone = "Enter your full phone number.";
  if (input.sender.email && !isEmail(input.sender.email)) errors.senderEmail = "That email doesn't look right.";
  if (input.receiver.name.length < 2) errors.receiverName = "Enter the receiver's full name.";
  if (!isPhone(input.receiver.phone)) errors.receiverPhone = "Enter the receiver's full phone number.";
  if (input.receiver.email && !isEmail(input.receiver.email)) errors.receiverEmail = "That email doesn't look right.";
  if (input.description.length < 2) errors.description = "Say what you're sending, e.g. clothes, shoes, foodstuff.";
  if (lane.method === "air" && input.boxes < 1) errors.boxes = "How many boxes are you bringing?";
  if (lane.method === "ocean" && input.small + input.large < 1) errors.barrels = "How many barrels are you bringing?";
  if (Object.keys(errors).length) return { errors };

  const code = await app.createDropoff(userId, input);
  await Promise.all([
    app.saveReceiver(userId, input.receiver),
    app.updateProfile(userId, { name: input.sender.name, phone: input.sender.phone }),
  ]);
  throw redirect(`/account/dropoffs/${code}?new=1`);
}

export default function DropoffForm({ loaderData, actionData }: Route.ComponentProps) {
  const { account, receivers } = loaderData;
  const errors: Record<string, string> = actionData?.errors ?? {};
  const busy = useNavigation().state !== "idle";

  const [lane, setLane] = useState(LANES[0].value);
  const current = LANES.find((l) => l.value === lane)!;
  const [senderPhone, setSenderPhone] = useState(account.phone);
  const [receiver, setReceiver] = useState({ name: "", phone: "", email: "" });
  const [picked, setPicked] = useState<string | null>(null);

  const pick = (id: string | null) => {
    setPicked(id);
    const r = receivers.find((x) => String(x.id) === id);
    setReceiver(r ? { name: r.name, phone: r.phone, email: r.email } : { name: "", phone: "", email: "" });
  };

  return (
    <Container size="sm" py={{ base: 28, sm: 56 }}>
      <Stack gap="xl">
        <div>
          <Title order={1} fz={{ base: 30, sm: 40 }}>
            Drop-off form
          </Title>
          <Text className="muted" mt={6}>
            Fill this in before you come. At the counter we scan your code, weigh your boxes and you're done.
          </Text>
        </div>

        {Object.keys(errors).length > 0 && (
          <Alert color="red" title="A few things to fix">
            {Object.values(errors).slice(0, 3).join(" ")}
          </Alert>
        )}

        <Form method="post">
          <input type="hidden" name="lane" value={lane} />
          <input type="hidden" name="senderPhone" value={senderPhone} />
          <input type="hidden" name="receiverPhone" value={receiver.phone} />
          <Stack gap="xl">
            <FormSection title="Where is it going?">
              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                {LANES.map((l) => (
                  <button
                    key={l.value}
                    type="button"
                    className="lane-card"
                    data-active={l.value === lane || undefined}
                    onClick={() => setLane(l.value)}
                    aria-pressed={l.value === lane}
                  >
                    {l.method === "air" ? <IconPlane size={22} /> : <IconBarrel size={22} />}
                    <Text fw={800} lh={1.2} mt={8}>
                      {l.label}
                    </Text>
                    <Text fz="sm" className="muted">
                      {l.hint}
                    </Text>
                  </button>
                ))}
              </SimpleGrid>
            </FormSection>

            <FormSection title="You (the sender)">
              <Stack gap="md">
                <TextInput name="senderName" label="Full name" required defaultValue={account.name} error={errors.senderName} autoComplete="name" />
                <PhoneField
                  label="Phone"
                  required
                  value={senderPhone}
                  defaultCountry={current.from === "lagos" ? "+234" : "+1"}
                  onChange={setSenderPhone}
                  error={errors.senderPhone}
                />
                <TextInput
                  name="senderEmail"
                  label="Email"
                  type="email"
                  defaultValue={account.email}
                  description="We send your reference number and pickup notice here."
                  inputWrapperOrder={["label", "input", "description", "error"]}
                  error={errors.senderEmail}
                  autoComplete="email"
                />
              </Stack>
            </FormSection>

            <FormSection title={`Receiver in ${CITY[current.to].name}`}>
              <Stack gap="md">
                {receivers.length > 0 && (
                  <div>
                    <Text fz="sm" fw={600} mb={6}>
                      Send to someone you've sent to before
                    </Text>
                    <Chip.Group value={picked ?? ""} onChange={(v) => pick((v as string) || null)}>
                      <Group gap={6}>
                        {receivers.map((r) => (
                          <Chip key={r.id} value={String(r.id)} variant="outline">
                            {r.name}
                          </Chip>
                        ))}
                        <Chip value="" variant="outline">
                          Someone new
                        </Chip>
                      </Group>
                    </Chip.Group>
                  </div>
                )}
                <TextInput
                  name="receiverName"
                  label="Full name"
                  description="As on their ID. They show it when they pick up."
                  inputWrapperOrder={["label", "input", "description", "error"]}
                  required
                  value={receiver.name}
                  onChange={(e) => setReceiver({ ...receiver, name: e.currentTarget.value })}
                  error={errors.receiverName}
                />
                <PhoneField
                  key={picked ?? "new"}
                  label="Phone"
                  required
                  value={receiver.phone}
                  defaultCountry={current.to === "lagos" ? "+234" : "+1"}
                  onChange={(phone) => setReceiver((r) => ({ ...r, phone }))}
                  error={errors.receiverPhone}
                />
                <TextInput
                  name="receiverEmail"
                  label="Email (optional)"
                  type="email"
                  value={receiver.email}
                  onChange={(e) => setReceiver({ ...receiver, email: e.currentTarget.value })}
                  error={errors.receiverEmail}
                />
              </Stack>
            </FormSection>

            <FormSection title="What are you sending?">
              <Stack gap="md">
                <TextInput name="description" label="What's inside" required placeholder="Clothes, shoes, foodstuff" error={errors.description} />
                {current.method === "air" ? (
                  <NumberInput
                    name="boxes"
                    label="How many boxes"
                    description="We weigh and measure them at the counter."
                    inputWrapperOrder={["label", "input", "description", "error"]}
                    min={1}
                    max={50}
                    defaultValue={1}
                    maw={220}
                    error={errors.boxes}
                  />
                ) : (
                  <SimpleGrid cols={2} maw={400}>
                    <NumberInput name="small" label="Small barrels" min={0} max={50} defaultValue={0} />
                    <NumberInput name="large" label="Large barrels" min={0} max={50} defaultValue={1} error={errors.barrels} />
                  </SimpleGrid>
                )}
                <Textarea name="notes" label="Anything we should know (optional)" placeholder="Fragile items, who's dropping off for you…" autosize minRows={2} />
              </Stack>
            </FormSection>

            <Button type="submit" size="lg" loading={busy}>
              Get my drop-off code
            </Button>
          </Stack>
        </Form>
      </Stack>
    </Container>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <Title order={2} fz={20} mb="sm">
        {title}
      </Title>
      {children}
    </section>
  );
}
