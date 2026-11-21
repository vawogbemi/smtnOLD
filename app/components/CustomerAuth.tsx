import { useSignIn, useSignUp } from "@clerk/react-router/legacy";
import { isClerkAPIResponseError } from "@clerk/react-router/errors";
import { Alert, Anchor, Button, Loader, PinInput, Stack, Text, TextInput } from "@mantine/core";
import { IconArrowLeft, IconBrandApple, IconBrandGoogleFilled, IconMail } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

// Our own sign-in form on top of Clerk. One flow for everyone:
// - Continue with Google or Apple, or
// - type an email, get a 6-digit code. New emails get an account automatically,
//   so customers never have to choose between "sign in" and "sign up".

type Step = { kind: "start" } | { kind: "code"; email: string; mode: "signIn" | "signUp" } | { kind: "name"; email: string };

function message(err: unknown) {
  if (isClerkAPIResponseError(err)) {
    const first = err.errors[0];
    switch (first?.code) {
      case "form_code_incorrect":
        return "That code isn't right. Check the email and try again.";
      case "verification_expired":
        return "That code has expired. Send a new one.";
      case "form_param_format_invalid":
      case "form_identifier_invalid":
        return "Enter a valid email address.";
      case "too_many_requests":
        return "Too many tries. Wait a minute and try again.";
      case "strategy_for_user_invalid":
        return "This email signs in with Google or Apple. Use that button instead.";
    }
    return first?.longMessage || first?.message || "Something went wrong. Try again.";
  }
  return "Couldn't reach the sign-in service. Check your connection and try again.";
}

const notFound = (err: unknown) =>
  isClerkAPIResponseError(err) && err.errors.some((e) => e.code === "form_identifier_not_found");

export function CustomerAuth({ redirectTo }: { redirectTo: string }) {
  const signInState = useSignIn();
  const signUpState = useSignUp();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>({ kind: "start" });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState({ first: "", last: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Back from Google or Apple but Clerk still needs a name (Apple can hide it).
  const pending = signUpState.isLoaded ? signUpState.signUp : undefined;
  useEffect(() => {
    if (pending?.status === "missing_requirements" && pending.missingFields.some((f) => f === "first_name" || f === "last_name")) {
      setStep({ kind: "name", email: pending.emailAddress ?? "" });
    }
  }, [pending?.status, pending?.missingFields, pending?.emailAddress]);

  if (!signInState.isLoaded || !signUpState.isLoaded) {
    return (
      <Stack align="center" py={48}>
        <Loader aria-label="Loading sign-in" />
      </Stack>
    );
  }
  const { signIn, setActive } = signInState;
  const { signUp } = signUpState;

  const finish = async (sessionId: string | null) => {
    if (!sessionId) throw new Error("No session");
    await setActive({ session: sessionId });
    navigate(redirectTo, { replace: true });
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(null);
    }
  };

  const social = (strategy: "oauth_google" | "oauth_apple") =>
    run(strategy, () =>
      signIn.authenticateWithRedirect({
        strategy,
        redirectUrl: "/sso-callback",
        redirectUrlComplete: redirectTo,
      }),
    );

  const sendCode = (address = email.trim().toLowerCase()) =>
    run("email", async () => {
      try {
        await signIn.create({ strategy: "email_code", identifier: address });
        setStep({ kind: "code", email: address, mode: "signIn" });
      } catch (err) {
        if (!notFound(err)) throw err;
        // New customer: create the account with the same email.
        await signUp.create({ emailAddress: address });
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setStep({ kind: "code", email: address, mode: "signUp" });
      }
      setCode("");
    });

  const checkCode = (value: string) =>
    step.kind === "code" &&
    run("code", async () => {
      if (step.mode === "signIn") {
        const result = await signIn.attemptFirstFactor({ strategy: "email_code", code: value });
        if (result.status === "complete") return finish(result.createdSessionId);
        throw new Error(result.status ?? "incomplete");
      }
      const result = await signUp.attemptEmailAddressVerification({ code: value });
      if (result.status === "complete") return finish(result.createdSessionId);
      if (result.missingFields.some((f) => f === "first_name" || f === "last_name")) {
        setStep({ kind: "name", email: step.email });
        return;
      }
      throw new Error(`Missing ${result.missingFields.join(", ")}`);
    });

  const saveName = () =>
    run("name", async () => {
      const result = await signUp.update({ firstName: name.first.trim(), lastName: name.last.trim() });
      if (result.status === "complete") return finish(result.createdSessionId);
      throw new Error(`Missing ${result.missingFields.join(", ")}`);
    });

  if (step.kind === "code") {
    return (
      <Stack gap="lg">
        <Anchor component="button" type="button" fz="sm" onClick={() => setStep({ kind: "start" })} style={{ alignSelf: "flex-start" }}>
          <IconArrowLeft size={14} style={{ verticalAlign: -2 }} /> Use a different email
        </Anchor>
        <div>
          <Text fw={800} fz={22} lh={1.2}>
            Check your email
          </Text>
          <Text className="muted" mt={6}>
            We sent a 6-digit code to <strong style={{ color: "var(--ink)" }}>{step.email}</strong>. It can take a minute, and may be in spam.
          </Text>
        </div>
        <PinInput
          length={6}
          type="number"
          oneTimeCode
          size="lg"
          value={code}
          onChange={setCode}
          onComplete={checkCode}
          error={!!error}
          disabled={busy === "code"}
          aria-label="6-digit code"
          className="auth-code"
          autoFocus
        />
        {error && (
          <Text c="red" fz="sm" role="alert">
            {error}
          </Text>
        )}
        <Button size="md" onClick={() => checkCode(code)} disabled={code.length !== 6} loading={busy === "code"}>
          Continue
        </Button>
        <Text fz="sm" className="muted">
          No code?{" "}
          <Anchor component="button" type="button" onClick={() => sendCode(step.email)} disabled={!!busy}>
            Send a new one
          </Anchor>
        </Text>
      </Stack>
    );
  }

  if (step.kind === "name") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveName();
        }}
      >
        <Stack gap="md">
          <div>
            <Text fw={800} fz={22} lh={1.2}>
              One last thing
            </Text>
            <Text className="muted" mt={6}>
              Your name, as on your ID. We use it on your drop-off forms.
            </Text>
          </div>
          <TextInput label="First name" required autoComplete="given-name" value={name.first} onChange={(e) => setName({ ...name, first: e.currentTarget.value })} />
          <TextInput label="Last name" required autoComplete="family-name" value={name.last} onChange={(e) => setName({ ...name, last: e.currentTarget.value })} />
          {error && (
            <Text c="red" fz="sm" role="alert">
              {error}
            </Text>
          )}
          <Button type="submit" size="md" loading={busy === "name"}>
            Finish
          </Button>
        </Stack>
      </form>
    );
  }

  return (
    <StartView
      email={email}
      setEmail={setEmail}
      busy={busy}
      error={error}
      onSocial={social}
      onEmail={() => sendCode()}
    />
  );
}

/** Local preview without Clerk: the same screen, buttons do nothing. */
export function CustomerAuthPreview() {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const off = () => setNote("Local preview: sign-in is switched off on this computer.");
  return <StartView email={email} setEmail={setEmail} busy={null} error={note} onSocial={off} onEmail={off} />;
}

function StartView({
  email,
  setEmail,
  busy,
  error,
  onSocial,
  onEmail,
}: {
  email: string;
  setEmail: (v: string) => void;
  busy: string | null;
  error: string | null;
  onSocial: (strategy: "oauth_google" | "oauth_apple") => void;
  onEmail: () => void;
}) {
  return (
    <Stack gap="md">
      <Button
        size="lg"
        variant="default"
        className="auth-social"
        leftSection={<IconBrandGoogleFilled size={20} />}
        onClick={() => onSocial("oauth_google")}
        loading={busy === "oauth_google"}
        disabled={!!busy && busy !== "oauth_google"}
      >
        Continue with Google
      </Button>
      <Button
        size="lg"
        color="dark"
        className="auth-social auth-apple"
        leftSection={<IconBrandApple size={20} />}
        onClick={() => onSocial("oauth_apple")}
        loading={busy === "oauth_apple"}
        disabled={!!busy && busy !== "oauth_apple"}
      >
        Continue with Apple
      </Button>

      <div className="auth-or">
        <span>or use your email</span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onEmail();
        }}
      >
        <Stack gap="sm">
          <TextInput
            type="email"
            label="Email"
            size="md"
            required
            withAsterisk={false}
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            leftSection={<IconMail size={18} />}
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
          />
          <Button type="submit" size="md" loading={busy === "email"} disabled={!!busy && busy !== "email"}>
            Email me a code
          </Button>
        </Stack>
      </form>

      {error && (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      )}
      {/* Clerk's bot protection renders its check here when it needs one. */}
      <div id="clerk-captcha" />
      <Text fz="xs" className="muted">
        New here? Same buttons. We create your account the first time you sign in.
      </Text>
    </Stack>
  );
}
