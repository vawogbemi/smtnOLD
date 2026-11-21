import { Anchor, Button, Group, Stack, Text } from "@mantine/core";
import { IconCalculator, IconHelpCircle, IconPhone, IconPlus, IconSearch } from "@tabler/icons-react";
import { Link, NavLink } from "react-router";

const NAV = [
  { to: "/tracking", label: "Track" },
  { to: "/pricing", label: "Prices" },
  { to: "/faq", label: "Help" },
  { to: "/contact", label: "Contact" },
];

// Phone tab bar for the public site, same shape as the customer app's.
const BAR = [
  { to: "/tracking", label: "Track", icon: IconSearch },
  { to: "/pricing", label: "Prices", icon: IconCalculator },
  { to: "/form", label: "Drop-off", icon: IconPlus, fab: true },
  { to: "/faq", label: "Help", icon: IconHelpCircle },
  { to: "/contact", label: "Contact", icon: IconPhone },
];

export function SiteHeader() {
  return (
    <header className="cust-top">
      <div className="cust-top-inner" style={{ maxWidth: 1180 }}>
        <Link to="/" className="cust-brand" aria-label="SMTN Cargo home">
          <img src="/logo.png" alt="" />
        </Link>
        <nav className="cust-tabs" aria-label="Main">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} prefetch="intent" className={({ isActive }) => (isActive ? "active" : "")}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <Button component={Link} to="/account" size="sm" radius="xl" px="md">
          Sign in
        </Button>
      </div>
    </header>
  );
}

export const OFFICES = [
  {
    city: "Toronto",
    code: "YYZ",
    name: "Mississauga office",
    address: "7490 Bath Road, Mississauga, Ontario L4T 1L2",
    phone: "(416) 740 9716",
    tel: "+14167409716",
  },
  {
    city: "Lagos",
    code: "LOS",
    name: "Lagos office",
    address: "Pen Cinema, 59 Primatek Plaza, Iju Road, Agege, Lagos",
    phone: "(090) 7863 7172",
    tel: "+2349078637172",
  },
];

export const HOURS = "Monday to Friday 9 am – 5 pm, Saturday 12 pm – 4 pm";
export const CONTACT_EMAIL = "info@smtninternational.com";

/** An office as a ticket: address with directions, phone with a call link. */
export function OfficeTicket({ office }: { office: (typeof OFFICES)[number] }) {
  return (
    <div className="ticket office">
      <div className="ticket-band">
        <span>{office.name}</span>
        <b>{office.code}</b>
      </div>
      <div className="ticket-row">
        <div>
          <small>Address</small>
          {office.address}
        </div>
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(office.address)}`} target="_blank" rel="noreferrer" style={{ color: "var(--blue)", flexShrink: 0 }}>
          Directions
        </a>
      </div>
      <div className="ticket-row">
        <div>
          <small>Phone</small>
          <a href={`tel:${office.tel}`} style={{ color: "var(--ink)" }}>
            {office.phone}
          </a>
        </div>
        <a href={`tel:${office.tel}`} style={{ color: "var(--blue)", flexShrink: 0 }}>
          Call
        </a>
      </div>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-foot-inner">
        <div className="site-foot-brand">
          <div className="auth-route wide" aria-hidden>
            YYZ <span>⇄</span> LOS
          </div>
          <Text fw={800} fz="lg" mt={8} c="white">
            SMTN International
          </Text>
          <Text fz="sm" c="#b3b3b3" mt={4} maw={300}>
            Parcels and barrels between Toronto and Lagos since 2010.
          </Text>
          <Anchor href={`mailto:${CONTACT_EMAIL}`} fz="sm" c="#9fb8de" mt={10} display="block">
            {CONTACT_EMAIL}
          </Anchor>
        </div>
        {OFFICES.map((office) => (
          <Stack gap={4} key={office.code} className="site-foot-office">
            <Text fw={800} c="white">
              {office.name}
            </Text>
            <Text fz="sm" c="#b3b3b3">
              {office.address}
            </Text>
            <Anchor href={`tel:${office.tel}`} fz="sm" c="#9fb8de">
              {office.phone}
            </Anchor>
          </Stack>
        ))}
        <Stack gap={6} className="site-foot-links">
          {[...NAV, { to: "/form", label: "Drop-off form" }, { to: "/account", label: "Your account" }].map((item) => (
            <Anchor key={item.to} component={Link} to={item.to} fz="sm" c="#d9d9d9">
              {item.label}
            </Anchor>
          ))}
        </Stack>
      </div>
      <Group justify="space-between" className="site-foot-base">
        <Text fz="xs" c="#8a8a8a">
          © {new Date().getFullYear()} SMTN International
        </Text>
        <Text fz="xs" c="#8a8a8a">
          {HOURS}
        </Text>
      </Group>
    </footer>
  );
}

export function SiteBar() {
  return (
    <nav className="cust-bar" aria-label="Main">
      {BAR.map(({ to, label, icon: Icon, fab }) => (
        <NavLink key={to} to={to} prefetch="intent" className={({ isActive }) => [fab ? "cust-fab" : "", isActive ? "active" : ""].join(" ")}>
          <span>
            <Icon size={fab ? 26 : 22} stroke={fab ? 2.4 : 1.8} />
          </span>
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <SiteBar />
    </div>
  );
}
