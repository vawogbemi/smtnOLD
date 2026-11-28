import { ActionIcon, Anchor, Badge, Group, Modal, Stack, Tabs, Text, Title } from "@mantine/core";
import { IconHelpCircle } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";

const AUTO_SHOW_KEY = "smtn-help-guide-until-v2";
const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;

const pages = [
  { value: "references", label: "References", title: "Create and find references", to: "/dashboard/shipments", link: "Open shipments", text: "Create an order to get a reference. Search shipment details by name, phone, reference, contents, staff note, or box number. Tap a phone number to copy it." },
  { value: "receivers", label: "Receivers", title: "Update receiver details", to: "/dashboard/shipments", link: "Find an order", text: "Open an order reference to review or correct the receiver’s name, phone, and email before pickup." },
  { value: "labels", label: "Labels", title: "Print and track labels", to: "/dashboard/shipments", link: "Open shipments", text: "Print one box label, every label, or only labels not printed before. The Labels tab keeps print counts and last print times." },
  { value: "dropoffs", label: "Drop-offs", title: "Customer drop-offs", to: "/dashboard/dropoffs", link: "Open drop-offs", text: "Customers submit parcel details online. Review requests in the Drop-offs queue and approve them into real shipment orders." },
  { value: "delivery", label: "Delivery", title: "Delivery requests and courier booking", to: "/dashboard/deliveries", link: "Open deliveries", text: "Customers request delivery from their tracking page. In Deliveries, check the address and box sizes, compare Shippo rates, and buy a Toronto courier label. Live bookings charge the Shippo account; Lagos courier bookings are not set up yet." },
];

/** A short feature tour shown on dashboard visits for its first two weeks. */
export function HelpGuide() {
  const [opened, setOpened] = useState(false);
  const [tab, setTab] = useState<string | null>("references");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(AUTO_SHOW_KEY);
      const now = Date.now();
      if (stored === null) {
        localStorage.setItem(AUTO_SHOW_KEY, String(now + TWO_WEEKS));
        setOpened(true);
      } else if (Number(stored) > now) setOpened(true);
    } catch {
      // Keep the guide available through the Help button if storage is unavailable.
    }
  }, []);

  const active = pages.find((page) => page.value === tab) ?? pages[0];

  return (
    <>
      <ActionIcon className="help-guide-button" variant="filled" color="smtn" size="lg" radius="xl" aria-label="Open help and feature tour" title="Help and feature tour" onClick={() => setOpened(true)}>
        <IconHelpCircle size={21} />
      </ActionIcon>
      <Modal opened={opened} onClose={() => setOpened(false)} title={<Title order={2} fz="h3">What’s new</Title>} centered size="xl" closeOnClickOutside={false} closeOnEscape={false} closeButtonProps={{ "aria-label": "Close guide and continue" }} overlayProps={{ backgroundOpacity: 0.6, blur: 2 }}>
        <Stack gap="md">
          <Text c="dimmed">Explore the latest staff tools. Choose a tab to see what changed. Close with the <strong>×</strong> to continue; this guide returns on dashboard visits for the next 14 days.</Text>
          <Tabs value={tab} onChange={setTab} keepMounted={false}>
            <Tabs.List className="whats-new-tabs" aria-label="What's new features">
              {pages.map((page) => <Tabs.Tab key={page.value} value={page.value}>{page.label}</Tabs.Tab>)}
            </Tabs.List>
            {pages.map((page) => <Tabs.Panel key={page.value} value={page.value} pt="md">
              <FeatureScreenshot feature={page.value} />
            </Tabs.Panel>)}
          </Tabs>
          <Group justify="space-between" align="flex-start" wrap="wrap">
            <div>
              <Group gap="xs"><Badge color="smtn" variant="light">NEW</Badge><Title order={3} fz="md">{active.title}</Title></Group>
              <Text size="sm" mt={6} maw={650}>{active.text}</Text>
              <Anchor component={Link} to={active.to} size="sm" mt={8} display="inline-block">{active.link} ↗</Anchor>
            </div>
          </Group>
          <section className="local-guide-note">
            <Title order={3} fz="sm">Using localhost?</Title>
            <Text size="sm" mt={4}>Localhost is for testing only. It cannot save real order, customer, drop-off, or delivery records. Use <Anchor href="https://smtncargo.com" target="_blank" rel="noopener noreferrer">smtncargo.com</Anchor> for live work.</Text>
          </section>
        </Stack>
      </Modal>
    </>
  );
}

/** Dashboard-like visual previews illustrating where each new tool lives. */
function FeatureScreenshot({ feature }: { feature: string }) {
  const heading = feature === "delivery" ? "Delivery requests" : feature === "dropoffs" ? "Drop-offs" : feature === "labels" ? "Shipment labels" : feature === "receivers" ? "Order reference · SMT-1042" : "Shipments";
  return <div className="feature-shot" role="img" aria-label={`${heading} screen preview`}>
    <div className="feature-shot-top"><span className="feature-shot-dot"/><span className="feature-shot-dot"/><span className="feature-shot-dot"/><span className="feature-shot-brand">SMTN CARGO <span>STAFF</span></span></div>
    <div className="feature-shot-body">
      <aside className="feature-shot-side"><b>SMTN</b><i/><i/><i/><i/></aside>
      <div className="feature-shot-main">
        <Group justify="space-between" mb="sm"><strong>{heading}</strong><span className="feature-shot-pill">NEW</span></Group>
        {feature === "references" && <><div className="feature-shot-search">⌕ &nbsp; Search name, phone, reference…</div><div className="feature-shot-row"><b>SMT-1042</b><span>Toronto → Lagos</span><span>4 boxes</span></div><div className="feature-shot-row"><b>Amara Okafor</b><span>+1 416 555 0132</span><span className="feature-shot-blue">Copy phone</span></div></>}
        {feature === "receivers" && <><div className="feature-shot-row"><b>Receiver details</b><span className="feature-shot-blue">Edit</span></div><div className="feature-shot-input">Name&nbsp;&nbsp; Chika Okafor</div><div className="feature-shot-input">Phone&nbsp;&nbsp; +234 803 555 0110</div><div className="feature-shot-button">Save receiver</div></>}
        {feature === "labels" && <><div className="feature-shot-row"><b>Boxes · SMT-1042</b><span>4 labels</span></div><div className="feature-shot-row"><span>Box 1 · 12 kg</span><span>Printed 2 times</span></div><div className="feature-shot-row"><span>Box 2 · 8 kg</span><span>Not printed</span></div><div className="feature-shot-button">Print unprinted labels</div></>}
        {feature === "dropoffs" && <><div className="feature-shot-row"><b>New customer requests</b><span className="feature-shot-pill">2 waiting</span></div><div className="feature-shot-row"><span>Toronto → Lagos · Air</span><span>3 boxes</span></div><div className="feature-shot-row"><span>Receiver: Kemi Adebayo</span><span className="feature-shot-blue">Review</span></div><div className="feature-shot-button">Approve as order</div></>}
        {feature === "delivery" && <><div className="feature-shot-row"><b>Request · SMT-1042</b><span className="feature-shot-pill">OPEN</span></div><div className="feature-shot-row"><span>Toronto · 4 boxes</span><span>Delivery requested</span></div><div className="feature-shot-row"><b>Shippo rates</b><span>$18.42 · UPS</span></div><div className="feature-shot-button">Book courier</div></>}
      </div>
    </div>
    <div className="feature-shot-caption">SCREEN PREVIEW · {heading.toUpperCase()}</div>
  </div>;
}
