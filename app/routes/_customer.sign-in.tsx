import { Navigate, useSearchParams } from "react-router";
import { CustomerAuth, CustomerAuthPreview } from "~/components/CustomerAuth";
import { useCustomerSession } from "~/lib/customer-session";
import type { Route } from "./+types/_customer.sign-in";

export const meta: Route.MetaFunction = () => [
  { title: "Sign in — SMTN Cargo" },
  { name: "robots", content: "noindex" },
];

const PERKS = [
  { title: "Fill in your form at home", body: "Sender, receiver and what's inside, before you leave the house." },
  { title: "One code at the counter", body: "We scan it, weigh your boxes and hand you your reference number." },
  { title: "Every order in one place", body: "Live status, pickup passes and the people you send to, saved." },
];

/** Only local paths, so a link can't bounce people to another site after signing in. */
function safeRedirect(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/account";
}

export default function SignIn() {
  const [params] = useSearchParams();
  const { signedIn, preview } = useCustomerSession();
  const redirectTo = safeRedirect(params.get("redirect_url"));
  if (signedIn && !preview) return <Navigate to={redirectTo} replace />;

  return (
    <div className="auth">
      <aside className="auth-side">
        <div className="auth-route wide" aria-hidden>
          YYZ <span>⇄</span> LOS
        </div>
        <h1>Ship without the paperwork.</h1>
        <ul>
          {PERKS.map((p) => (
            <li key={p.title}>
              <strong>{p.title}</strong>
              <span>{p.body}</span>
            </li>
          ))}
        </ul>
      </aside>
      <section className="auth-main">
        <div className="auth-card">
          <h2>Sign in or create an account</h2>
          <p className="muted">Use the same option every time and your orders stay together.</p>
          {preview ? <CustomerAuthPreview /> : <CustomerAuth redirectTo={redirectTo} />}
        </div>
      </section>
    </div>
  );
}
