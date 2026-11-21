import { Alert, Button, Stack, TextInput, Textarea } from "@mantine/core";
import { IconArrowLeft, IconBarrel, IconPlane } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { redirect, useNavigation, useSubmit } from "react-router";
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

const LANES: { value: string; from: City; to: City; method: Method; label: string; hint: string; price: string }[] = [
  { value: "toronto-lagos-air", from: "toronto", to: "lagos", method: "air", label: "Toronto → Lagos by air", hint: "Boxes, priced by weight", price: "from $11/kg" },
  { value: "toronto-lagos-ocean", from: "toronto", to: "lagos", method: "ocean", label: "Toronto → Lagos by sea", hint: "Barrels, one price each", price: "from $300" },
  { value: "lagos-toronto-air", from: "lagos", to: "toronto", method: "air", label: "Lagos → Toronto by air", hint: "Boxes, priced by weight", price: "from ₦5,500/kg" },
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

const STEPS = [
  { title: "Where is it going?", help: "Pick the route. You can change it at the counter if you need to." },
  { title: "About you", help: "We send your reference number and pickup notice here." },
  { title: "Who's picking it up?", help: "Their name as on their ID. They show it at our office." },
  { title: "What are you sending?", help: "We weigh and measure everything at the counter." },
  { title: "Check and send", help: "Make sure everything is right. You get a code to show at the counter." },
];

// Which step each server-side error belongs to.
const ERROR_STEP: Record<string, number> = {
  senderName: 1,
  senderPhone: 1,
  senderEmail: 1,
  receiverName: 2,
  receiverPhone: 2,
  receiverEmail: 2,
  description: 3,
  boxes: 3,
  barrels: 3,
};

type Person = { name: string; phone: string; email: string };

function checkStep(step: number, v: { sender: Person; receiver: Person; description: string; method: Method; boxes: number; small: number; large: number }) {
  const e: Record<string, string> = {};
  if (step === 1) {
    if (v.sender.name.trim().length < 2) e.senderName = "Enter your full name.";
    if (!isPhone(v.sender.phone)) e.senderPhone = "Enter your full phone number.";
    if (v.sender.email && !isEmail(v.sender.email.trim())) e.senderEmail = "That email doesn't look right.";
  }
  if (step === 2) {
    if (v.receiver.name.trim().length < 2) e.receiverName = "Enter their full name.";
    if (!isPhone(v.receiver.phone)) e.receiverPhone = "Enter their full phone number.";
    if (v.receiver.email && !isEmail(v.receiver.email.trim())) e.receiverEmail = "That email doesn't look right.";
  }
  if (step === 3) {
    if (v.description.trim().length < 2) e.description = "Say what's inside, e.g. clothes, shoes, foodstuff.";
    if (v.method === "air" && v.boxes < 1) e.boxes = "Add at least one box.";
    if (v.method === "ocean" && v.small + v.large < 1) e.barrels = "Add at least one barrel.";
  }
  return e;
}

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

export default function DropoffForm({ loaderData, actionData }: Route.ComponentProps) {
  const { account, receivers } = loaderData;
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";

  const [step, setStep] = useState(0);
  const [lane, setLane] = useState(LANES[0].value);
  const current = LANES.find((l) => l.value === lane)!;
  const [sender, setSender] = useState<Person>({ name: account.name, phone: account.phone, email: account.email });
  const [receiver, setReceiver] = useState<Person>({ name: "", phone: "", email: "" });
  const [picked, setPicked] = useState<number | null>(null);
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [boxes, setBoxes] = useState(1);
  const [barrels, setBarrels] = useState({ small: 0, large: 1 });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const values = { sender, receiver, description, method: current.method, boxes, small: barrels.small, large: barrels.large };

  // Server found something the steps missed: go back to it.
  useEffect(() => {
    const serverErrors = actionData?.errors;
    if (!serverErrors) return;
    setErrors(serverErrors);
    const first = Object.keys(serverErrors).map((k) => ERROR_STEP[k] ?? 4);
    setStep(Math.min(...first));
  }, [actionData]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [step]);

  const next = () => {
    const e = checkStep(step, values);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (step < STEPS.length - 1) setStep(step + 1);
    else
      submit(
        {
          lane,
          senderName: sender.name,
          senderPhone: sender.phone,
          senderEmail: sender.email,
          receiverName: receiver.name,
          receiverPhone: receiver.phone,
          receiverEmail: receiver.email,
          description,
          notes,
          boxes: String(boxes),
          small: String(barrels.small),
          large: String(barrels.large),
        },
        { method: "post" },
      );
  };

  const pick = (id: number | null) => {
    setPicked(id);
    const r = receivers.find((x) => x.id === id);
    setReceiver(r ? { name: r.name, phone: r.phone, email: r.email } : { name: "", phone: "", email: "" });
    setErrors({});
  };

  const packages =
    current.method === "air"
      ? `${boxes} box${boxes === 1 ? "" : "es"}`
      : [barrels.small && `${barrels.small} small`, barrels.large && `${barrels.large} large`].filter(Boolean).join(" + ") + " barrel" + (barrels.small + barrels.large === 1 ? "" : "s");

  return (
    <div className="cust-narrow">
      <div className="wiz-progress" aria-hidden>
        {STEPS.map((_, i) => (
          <i key={i} data-on={i <= step || undefined} />
        ))}
      </div>
      <div className="wiz-count">
        Step {step + 1} of {STEPS.length}
      </div>
      <h1 className="wiz-title">{STEPS[step].title}</h1>
      <p className="wiz-help">{STEPS[step].help}</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
        noValidate
      >
        <div className="wiz-step" key={step}>
          {step === 0 && (
            <div role="radiogroup" aria-label="Route">
              {LANES.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  role="radio"
                  aria-checked={l.value === lane}
                  className="route-opt"
                  data-active={l.value === lane || undefined}
                  onClick={() => setLane(l.value)}
                >
                  <span className="route-opt-icon">{l.method === "air" ? <IconPlane size={22} /> : <IconBarrel size={22} />}</span>
                  <span className="route-opt-text">
                    <strong>{l.label}</strong>
                    <span>{l.hint}</span>
                    <span className="route-opt-price">{l.price}</span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <Stack gap="md">
              <TextInput
                label="Full name"
                autoComplete="name"
                value={sender.name}
                onChange={(e) => setSender({ ...sender, name: e.currentTarget.value })}
                error={errors.senderName}
              />
              <PhoneField
                label="Phone"
                value={sender.phone}
                defaultCountry={current.from === "lagos" ? "+234" : "+1"}
                onChange={(phone) => setSender((s) => ({ ...s, phone }))}
                error={errors.senderPhone}
              />
              <TextInput
                label="Email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={sender.email}
                onChange={(e) => setSender({ ...sender, email: e.currentTarget.value })}
                error={errors.senderEmail}
              />
            </Stack>
          )}

          {step === 2 && (
            <>
              {receivers.length > 0 && (
                <div className="picks" role="radiogroup" aria-label="People you've sent to">
                  {receivers.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      role="radio"
                      aria-checked={picked === r.id}
                      className="pick"
                      data-active={picked === r.id || undefined}
                      onClick={() => pick(r.id)}
                    >
                      <i>{initialsOf(r.name)}</i>
                      {r.name.split(" ")[0]}
                    </button>
                  ))}
                  <button type="button" role="radio" aria-checked={picked === null} className="pick" data-active={picked === null || undefined} onClick={() => pick(null)}>
                    <i>+</i>
                    Someone new
                  </button>
                </div>
              )}
              <Stack gap="md">
                <TextInput
                  label="Full name"
                  value={receiver.name}
                  onChange={(e) => setReceiver({ ...receiver, name: e.currentTarget.value })}
                  error={errors.receiverName}
                />
                <PhoneField
                  key={picked ?? "new"}
                  label="Phone"
                  value={receiver.phone}
                  defaultCountry={current.to === "lagos" ? "+234" : "+1"}
                  onChange={(phone) => setReceiver((r) => ({ ...r, phone }))}
                  error={errors.receiverPhone}
                />
                <TextInput
                  label="Email (optional)"
                  type="email"
                  inputMode="email"
                  value={receiver.email}
                  onChange={(e) => setReceiver({ ...receiver, email: e.currentTarget.value })}
                  error={errors.receiverEmail}
                />
              </Stack>
            </>
          )}

          {step === 3 && (
            <Stack gap="md">
              <TextInput
                label="What's inside"
                placeholder="Clothes, shoes, foodstuff"
                value={description}
                onChange={(e) => setDescription(e.currentTarget.value)}
                error={errors.description}
              />
              <div>
                {current.method === "air" ? (
                  <Counter label="Boxes" hint="Any size. We measure them." value={boxes} min={1} onChange={setBoxes} />
                ) : (
                  <>
                    <Counter label="Small barrels" hint="$300 each" value={barrels.small} min={0} onChange={(small) => setBarrels((b) => ({ ...b, small }))} />
                    <Counter label="Large barrels" hint="$380 each" value={barrels.large} min={0} onChange={(large) => setBarrels((b) => ({ ...b, large }))} />
                  </>
                )}
                {(errors.boxes || errors.barrels) && (
                  <Alert color="red" variant="light" mt="sm">
                    {errors.boxes || errors.barrels}
                  </Alert>
                )}
              </div>
              <Textarea
                label="Anything we should know? (optional)"
                placeholder="Fragile items, who's dropping off for you…"
                autosize
                minRows={2}
                value={notes}
                onChange={(e) => setNotes(e.currentTarget.value)}
              />
            </Stack>
          )}

          {step === 4 && (
            <div className="ticket">
              <div className="ticket-band">
                <span>Drop-off</span>
                <b>
                  {CITY[current.from].code} → {CITY[current.to].code}
                </b>
              </div>
              <Review label="Route" value={`${current.label} · ${current.hint}`} onEdit={() => setStep(0)} />
              <Review label="From" value={`${sender.name} · ${sender.phone}${sender.email ? ` · ${sender.email}` : ""}`} onEdit={() => setStep(1)} />
              <Review label="To" value={`${receiver.name} · ${receiver.phone}${receiver.email ? ` · ${receiver.email}` : ""}`} onEdit={() => setStep(2)} />
              <Review label="Sending" value={`${packages} · ${description}${notes ? ` · ${notes}` : ""}`} onEdit={() => setStep(3)} />
            </div>
          )}
        </div>

        <div className="wiz-spacer" />
        <div className="wiz-actions">
          {step > 0 && (
            <Button type="button" variant="default" size="lg" onClick={() => setStep(step - 1)} aria-label="Back" px="md">
              <IconArrowLeft size={20} />
            </Button>
          )}
          <Button type="submit" size="lg" loading={busy}>
            {step === STEPS.length - 1 ? "Get my drop-off code" : "Continue"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function Counter({ label, hint, value, min, onChange }: { label: string; hint: string; value: number; min: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <div>
        <strong>{label}</strong>
        <small>{hint}</small>
      </div>
      <div className="stepper-ctl">
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`One fewer ${label.toLowerCase()}`}>
          −
        </button>
        <output aria-live="polite" aria-label={label}>
          {value}
        </output>
        <button type="button" onClick={() => onChange(Math.min(50, value + 1))} disabled={value >= 50} aria-label={`One more ${label.toLowerCase()}`}>
          +
        </button>
      </div>
    </div>
  );
}

function Review({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="ticket-row">
      <div>
        <small>{label}</small>
        {value}
      </div>
      <button type="button" onClick={onEdit}>
        Edit
      </button>
    </div>
  );
}
