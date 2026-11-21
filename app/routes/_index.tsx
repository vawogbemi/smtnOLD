import { Anchor, Button, Group, Text } from "@mantine/core";
import { IconArrowRight, IconBarrel, IconPlane } from "@tabler/icons-react";
import { Form, Link } from "react-router";
import { QuoteCalculator } from "~/components/QuoteCalculator";
import { HOURS, OFFICES, OfficeTicket, PublicPage } from "~/components/site";
import { findLane, formatMoney } from "~/lib/pricing";
import type { City } from "~/lib/types";
import type { Route } from "./+types/_index";

export const links: Route.LinksFunction = () => [
  { rel: "preload", as: "image", href: "/hero.jpg", media: "(min-width: 1101px)" },
  { rel: "preload", as: "image", href: "/hero-1200.jpg", media: "(max-width: 1100px)" },
];

export const meta: Route.MetaFunction = () => [
  { title: "SMTN Cargo — Toronto ⇄ Lagos shipping" },
  {
    name: "description",
    content:
      "Air cargo and ocean barrels between Toronto and Lagos since 2010. Track your order, check prices and find our offices.",
  },
];

// Prices come straight from the price list so this page can't drift from it.
function airRange(from: City) {
  const lane = findLane(from, from === "toronto" ? "lagos" : "toronto", "air");
  if (!lane || lane.method !== "air") return { price: "", unit: "" };
  const rates = lane.tiers.map((t) => t.perKg);
  const heavy = lane.tiers[lane.tiers.length - 1].fromKg;
  return {
    price: `${formatMoney(Math.min(...rates), lane.currency)}–${formatMoney(Math.max(...rates), lane.currency)}`,
    unit: `per kg · cheapest from ${heavy} kg`,
  };
}
const barrels = findLane("toronto", "lagos", "ocean");
const barrelPrices = barrels && barrels.method === "ocean" ? barrels.barrels : { small: 0, large: 0 };

const ROUTES = [
  { from: "YYZ", to: "LOS", icon: IconPlane, title: "Toronto to Lagos by air", body: "Boxes, priced by the kilo.", ...airRange("toronto") },
  {
    from: "YYZ",
    to: "LOS",
    icon: IconBarrel,
    title: "Toronto to Lagos by sea",
    body: "Barrels, one price each.",
    price: formatMoney(barrelPrices.small, "CAD"),
    unit: `small · ${formatMoney(barrelPrices.large, "CAD")} large`,
  },
  { from: "LOS", to: "YYZ", icon: IconPlane, title: "Lagos to Toronto by air", body: "Boxes, priced by the kilo.", ...airRange("lagos") },
];

const STEPS = [
  { title: "Fill in your form", body: "Sender, receiver and what's inside, on your phone before you leave home.", isNew: true },
  { title: "Drop off", body: "Bring your boxes or barrels to Mississauga or Lagos. We weigh, measure and label every piece." },
  { title: "Track it", body: "Your reference number is your tracking number. Check it any time." },
  { title: "Pick up", body: "We email a pickup pass when it lands. Show it at the counter, or ask us to deliver." },
];

export default function Home() {
  return (
    <PublicPage>
      <section className="home-hero">
        <div className="home-hero-inner">
          <h1 className="home-route" aria-label="Toronto to Lagos and back">
            YYZ<span aria-hidden>⇄</span>LOS
          </h1>
          <h2>Parcels and barrels between Toronto and Lagos, by air and sea, since 2010.</h2>
        </div>
      </section>

      <div className="home-ticket-wrap">
        <div className="home-ticket">
          <div className="home-ticket-part">
            <h3>Track a shipment</h3>
            <Form method="get" action="/tracking" className="home-track" role="search">
              <label htmlFor="hero-ref" style={{ position: "absolute", left: -9999 }}>
                Reference number
              </label>
              <input id="hero-ref" name="ref" inputMode="numeric" autoComplete="off" placeholder="e.g. 1417" required />
              <Button type="submit" size="md">
                Track
              </Button>
            </Form>
            <Text fz="sm" className="muted" mt={10}>
              It's on your receipt email and every box label.
            </Text>
          </div>
          <div className="home-ticket-cut" aria-hidden />
          <div className="home-ticket-part">
            <h3>Sending something?</h3>
            <Text className="muted" fz="sm" mb={12}>
              Fill in your drop-off form at home. At the counter we just scan your code.
            </Text>
            <Group gap="sm">
              <Button component={Link} to="/form" size="md" color="dark" rightSection={<IconArrowRight size={18} />}>
                Drop-off form
              </Button>
              <Anchor component={Link} to="/pricing" fw={700} fz="sm">
                See prices
              </Anchor>
            </Group>
          </div>
        </div>
      </div>

      <section className="band">
        <div className="band-inner">
          <h2 className="band-title">Three routes, one team.</h2>
          <p className="band-lead">Shipping is paid where you drop off. Clearance is paid where you pick up.</p>
          <div className="route-cards">
            {ROUTES.map((r) => (
              <Link key={r.title} to="/pricing" className="route-card">
                <div className="route-card-band">
                  <span>
                    {r.from} → {r.to}
                  </span>
                  <r.icon size={22} />
                </div>
                <div className="route-card-body">
                  <strong>{r.title}</strong>
                  <span>{r.body}</span>
                  <div className="route-card-price num">
                    {r.price}
                    <small>{r.unit}</small>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="band band-soft">
        <div className="band-inner">
          <h2 className="band-title">How it works</h2>
          <ol className="howto">
            {STEPS.map((step) => (
              <li key={step.title} data-new={step.isNew || undefined}>
                <strong>
                  {step.title}
                  {step.isNew && <em>New</em>}
                </strong>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band">
        <div className="band-inner calc-grid">
          <div>
            <h2 className="band-title">What will it cost?</h2>
            <p className="band-lead">
              Air boxes are charged on the actual weight or the size weight, whichever is higher. Measure before you pack, then try it here.
            </p>
            <Anchor component={Link} to="/pricing" fw={800} mt={16} display="inline-block">
              Full price list
            </Anchor>
          </div>
          <QuoteCalculator />
        </div>
      </section>

      <section className="band" style={{ paddingTop: 0 }}>
        <div className="band-inner">
          <div className="promo">
            <div>
              <div className="auth-route wide" aria-hidden>
                Skip the queue
              </div>
              <h2>Your form, filled in before you arrive.</h2>
              <p>Sign in with Google, Apple or email. Save the people you send to, see every order, and get a code to show at the counter.</p>
              <Group gap="sm">
                <Button component={Link} to="/form" size="lg">
                  Start a drop-off form
                </Button>
                <Button component={Link} to="/account" size="lg" variant="white" color="dark">
                  Sign in
                </Button>
              </Group>
            </div>
            <div className="promo-stub" aria-hidden>
              <div className="stub-code">K7QM2X</div>
              <div className="promo-stub-body">
                <small>Drop-off code</small>
                <strong>To Chidi in Lagos</strong>
                <span className="muted">2 boxes · Clothes and shoes</span>
                <Text fz="sm" fw={750} c="blue">
                  Show this at the counter
                </Text>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="band band-soft">
        <div className="band-inner">
          <h2 className="band-title">Two offices, one route.</h2>
          <p className="band-lead">{HOURS}.</p>
          <div className="offices">
            {OFFICES.map((office) => (
              <OfficeTicket key={office.code} office={office} />
            ))}
          </div>
        </div>
      </section>
    </PublicPage>
  );
}

