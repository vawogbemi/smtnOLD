import QRCode from "qrcode";
import { requireStaff } from "~/lib/auth.server";
import { settings } from "~/lib/env.server";
import type { Route } from "./+types/dashboard_.poster";

// A printable letter-size poster for the counter: scan to fill in the drop-off form.
export const meta: Route.MetaFunction = () => [{ title: "Drop-off form poster — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  const url = `${settings().appUrl.replace("://www.", "://")}/form`;
  const qr = await QRCode.toString(url, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#ffffff" },
  });
  return { qr, display: url.replace(/^https?:\/\//, "") };
}

export default function Poster({ loaderData }: Route.ComponentProps) {
  const { qr, display } = loaderData;
  return (
    <div className="poster-page">
      <div className="poster-tools">
        <button type="button" onClick={() => window.print()}>
          Print
        </button>
        <span>Letter or A4. Turn off headers and footers in the print dialog.</span>
      </div>
      <article className="poster">
        <header className="poster-band">
          <img src="/logo.png" alt="" width={84} height={84} />
          <span>SMTN Cargo</span>
        </header>
        <div className="poster-body">
          <h1>Skip the paperwork.</h1>
          <p className="poster-lead">Scan to fill in your drop-off form on your phone. Show your code at the counter.</p>
          <div className="poster-qr" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for ${display}`} />
          <p className="poster-url">{display}</p>
          <ol className="poster-steps">
            <li>
              <strong>Scan</strong> and sign in with Google or Apple.
            </li>
            <li>
              <strong>Fill in</strong> who it's for and what you're sending.
            </li>
            <li>
              <strong>Show your code</strong>. We weigh, label and give you your reference number.
            </li>
          </ol>
        </div>
        <footer className="poster-foot">Toronto ⇄ Lagos · Air cargo and ocean barrels · smtncargo.com</footer>
      </article>
    </div>
  );
}
