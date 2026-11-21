import { Alert, Anchor, Button, PasswordInput, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import { IconBackspace } from "@tabler/icons-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Form, Link, redirect, useNavigation, useSubmit } from "react-router";
import { getStaff, safeReturnTo, signInWithPassword } from "~/lib/auth.server";
import { settings } from "~/lib/env.server";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = () => [
  { title: "Sign in — SMTN Cargo" },
  { name: "robots", content: "noindex, nofollow" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const returnTo = safeReturnTo(new URL(request.url).searchParams.get("returnTo"));
  if (await getStaff(request)) throw redirect(returnTo);
  const password = settings().staffPassword;
  // A numeric password gets the phone-style keypad; anything else a text box.
  const pinLength = /^\d{4,8}$/.test(password) ? password.length : 0;
  return { returnTo, pinLength };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const result = await signInWithPassword(
    request,
    String(form.get("password") ?? ""),
    safeReturnTo(String(form.get("returnTo") ?? "")),
  );
  return { ...result, at: Date.now() };
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"];

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const { returnTo, pinLength } = loaderData;
  const busy = useNavigation().state !== "idle";
  const error = actionData?.error;
  const locked = Boolean(error && /Wait|paused/.test(error));

  return (
    <div className="pin-page">
      <Stack gap="lg" align="center" w="100%" maw={340}>
        <Link to="/" aria-label="SMTN Cargo home">
          <img src="/logo.png" alt="SMTN Cargo" width={84} height={84} />
        </Link>
        <Stack gap={4} align="center">
          <Title order={1} fz={26}>
            Enter staff PIN
          </Title>
          <Text className="muted" fz="sm">
            {pinLength ? `${pinLength} digits` : "Staff password"}
          </Text>
        </Stack>

        {pinLength ? (
          <PinPad length={pinLength} returnTo={returnTo} busy={busy} error={error} errorAt={actionData?.at} locked={locked} />
        ) : (
          <Form method="post" style={{ width: "100%" }}>
            <input type="hidden" name="returnTo" value={returnTo} />
            <Stack gap="md">
              {error && (
                <Alert color="red" variant="light">
                  {error}
                </Alert>
              )}
              <PasswordInput name="password" label="Staff password" autoComplete="current-password" required autoFocus size="md" />
              <Button type="submit" size="md" loading={busy}>
                Sign in
              </Button>
            </Stack>
          </Form>
        )}

        <Anchor component={Link} to="/" fz="sm" c="dimmed">
          Back to the website
        </Anchor>
      </Stack>
    </div>
  );
}

function PinPad({
  length,
  returnTo,
  busy,
  error,
  errorAt,
  locked,
}: {
  length: number;
  returnTo: string;
  busy: boolean;
  error?: string;
  errorAt?: number;
  locked: boolean;
}) {
  const [pin, setPin] = useState("");
  const [shake, setShake] = useState(false);
  const submit = useSubmit();
  const sent = useRef(false);

  // Wrong PIN: clear the dots and shake them, like a phone.
  useEffect(() => {
    if (!errorAt) return;
    setPin("");
    sent.current = false;
    setShake(true);
    const t = setTimeout(() => setShake(false), 450);
    return () => clearTimeout(t);
  }, [errorAt]);

  const press = useCallback(
    (key: string) => {
      if (busy || locked || sent.current) return;
      if (key === "back") return setPin((p) => p.slice(0, -1));
      if (!/^\d$/.test(key)) return;
      setPin((p) => {
        const next = (p + key).slice(0, length);
        if (next.length === length && !sent.current) {
          sent.current = true;
          submit({ password: next, returnTo }, { method: "post" });
        }
        return next;
      });
    },
    [busy, locked, length, returnTo, submit],
  );

  // Physical keyboards and number pads work too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  return (
    <Stack gap="lg" align="center" w="100%">
      <div
        className={`pin-dots${shake ? " shake" : ""}`}
        role="status"
        aria-label={`${pin.length} of ${length} digits entered`}
      >
        {Array.from({ length }, (_, i) => (
          <span key={i} className={`pin-dot${i < pin.length ? " filled" : ""}`} />
        ))}
      </div>

      <Text fz="sm" c={error ? "red.7" : "dimmed"} ta="center" mih={20} aria-live="polite">
        {busy ? "Checking…" : error ?? "Tap the numbers or type them"}
      </Text>

      <div className="pin-pad" aria-label="Number pad">
        {KEYS.map((key, i) =>
          key === "" ? (
            <span key={i} />
          ) : (
            <UnstyledButton
              key={i}
              className={`pin-key${key === "back" ? " pin-key-back" : ""}`}
              onClick={() => press(key)}
              disabled={busy || locked || (key === "back" && pin.length === 0)}
              aria-label={key === "back" ? "Delete last digit" : key}
            >
              {key === "back" ? <IconBackspace size={26} stroke={1.6} /> : key}
            </UnstyledButton>
          ),
        )}
      </div>
    </Stack>
  );
}
