import { Anchor } from "@mantine/core";
import { CONTACT_EMAIL, HOURS, OFFICES, OfficeTicket, PublicPage } from "~/components/site";
import type { Route } from "./+types/contact";

export const meta: Route.MetaFunction = () => [{ title: "Contact — SMTN Cargo" }];

export default function Contact() {
  return (
    <PublicPage>
      <div className="page">
        <header className="page-head">
          <div className="page-kicker">Contact</div>
          <h1 className="page-title">Come see us.</h1>
          <p className="page-lead">
            {HOURS}. Or email{" "}
            <Anchor href={`mailto:${CONTACT_EMAIL}`} fw={700}>
              {CONTACT_EMAIL}
            </Anchor>
            .
          </p>
        </header>
        <div className="offices" style={{ marginTop: 0 }}>
          {OFFICES.map((office) => (
            <OfficeTicket key={office.code} office={office} />
          ))}
        </div>
      </div>
    </PublicPage>
  );
}
