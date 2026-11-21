import { Accordion, Anchor, Button, Text } from "@mantine/core";
import { Link } from "react-router";
import { CONTACT_EMAIL, HOURS, PublicPage } from "~/components/site";
import type { Route } from "./+types/faq";

export const meta: Route.MetaFunction = () => [{ title: "Help — SMTN Cargo" }];

const QUESTIONS: { q: string; a: React.ReactNode }[] = [
  {
    q: "Where do I find my reference number?",
    a: "It's in the email we send when you drop off, and printed on every box label. The same number tracks your order and collects it at the other end.",
  },
  {
    q: "How is air cargo priced?",
    a: (
      <>
        By the kilogram, on whichever is heavier: what the box weighs, or its size weight (length × width
        × height in inches, divided by 366). The rate per kilo drops as the order gets heavier.{" "}
        <Anchor component={Link} to="/pricing">
          See prices
        </Anchor>
        .
      </>
    ),
  },
  {
    q: "What is the clearance fee?",
    a: "Shipments arriving in Toronto pass through Canadian customs. Clearance is $20 flat under 10 kg, then charged per kilogram, and is paid at our Mississauga office.",
  },
  {
    q: "Can I ship a barrel?",
    a: "Yes, from Toronto to Lagos by sea: $300 for a small barrel and $380 for a large one. Barrels take longer than air cargo.",
  },
  {
    q: "When do I pay?",
    a: "Shipping is paid where you drop off. Anything still owing shows on your pickup pass and is paid before you collect.",
  },
  {
    q: "How do I pick up?",
    a: "When your order is ready we email you a pickup pass. Show it at the destination office; staff scan it and hand over your boxes.",
  },
  {
    q: "Can you deliver to my door?",
    a: "Yes. On your tracking page choose Request delivery. We'll call you to confirm the cost and a time.",
  },
  {
    q: "Someone else is collecting for me. Is that fine?",
    a: "Yes. They'll need the pickup pass or the reference number, and staff may ask for ID that matches the receiver's name.",
  },
];

export default function Faq() {
  return (
    <PublicPage>
      <div className="page page-narrow">
        <header className="page-head">
          <div className="page-kicker">Help</div>
          <h1 className="page-title">Questions, answered.</h1>
        </header>
        <Accordion className="faq" variant="separated" radius={16} chevronPosition="right">
          {QUESTIONS.map(({ q, a }) => (
            <Accordion.Item key={q} value={q}>
              <Accordion.Control>{q}</Accordion.Control>
              <Accordion.Panel>
                <Text className="muted" lh={1.6}>
                  {a}
                </Text>
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion>
        <div className="tag" style={{ marginTop: 32 }}>
          <div className="tag-kicker">Still stuck?</div>
          <h1 style={{ fontSize: 30 }}>Talk to a person.</h1>
          <p>
            Call either office, {HOURS.charAt(0).toLowerCase() + HOURS.slice(1)}, or email{" "}
            <Anchor href={`mailto:${CONTACT_EMAIL}`} c="#9fb8de">
              {CONTACT_EMAIL}
            </Anchor>
            .
          </p>
          <Button component={Link} to="/contact" size="md" variant="white" color="dark">
            Office details
          </Button>
        </div>
      </div>
    </PublicPage>
  );
}
