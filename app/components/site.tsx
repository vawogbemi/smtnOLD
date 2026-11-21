import { Anchor, Burger, Button, Container, Drawer, Group, Stack, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { NavLink, Link } from "react-router";

const NAV = [
  { to: "/tracking", label: "Track" },
  { to: "/pricing", label: "Prices" },
  { to: "/faq", label: "Help" },
  { to: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const [opened, { toggle, close }] = useDisclosure(false);
  return (
    <header className="site-header">
      <Container size="lg" h={64}>
        <Group h="100%" justify="space-between" wrap="nowrap">
          <Link to="/" aria-label="SMTN Cargo home" style={{ display: "flex" }}>
            <img src="/logo.png" alt="" width={56} height={56} style={{ margin: "-4px 0" }} />
          </Link>
          <Group gap={4} wrap="nowrap">
            <Group gap={4} className="site-nav" visibleFrom="sm" component="nav">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} prefetch="intent">
                  {item.label}
                </NavLink>
              ))}
            </Group>
            <Button component={Link} to="/account" size="sm" ml={8}>
              Sign in
            </Button>
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" aria-label="Open menu" ml={4} />
          </Group>
        </Group>
      </Container>
      <Drawer opened={opened} onClose={close} hiddenFrom="sm" size="xs" position="right">
        <Stack className="site-nav" gap={4} component="nav">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} onClick={close}>
              {item.label}
            </NavLink>
          ))}
        </Stack>
      </Drawer>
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

export function SiteFooter() {
  return (
    <footer className="site-footer" style={{ borderTop: "1px solid var(--line)" }}>
      <Container size="lg" py={40}>
        <Group justify="space-between" align="flex-start" gap={32}>
          <Stack gap={6} maw={320}>
            <Text fw={800}>SMTN International</Text>
            <Text fz="sm" className="muted">
              Parcels and barrels between Toronto and Lagos since 2010.
            </Text>
            <Anchor href={`mailto:${CONTACT_EMAIL}`} fz="sm">
              {CONTACT_EMAIL}
            </Anchor>
          </Stack>
          {OFFICES.map((office) => (
            <Stack gap={4} key={office.code} maw={260}>
              <Text fw={700} fz="sm">
                {office.name}
              </Text>
              <Text fz="sm" className="muted">
                {office.address}
              </Text>
              <Anchor href={`tel:${office.tel}`} fz="sm">
                {office.phone}
              </Anchor>
            </Stack>
          ))}
        </Group>
        <Text fz="xs" className="muted" mt={32}>
          © {new Date().getFullYear()} SMTN International
        </Text>
      </Container>
    </footer>
  );
}

export function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </>
  );
}
