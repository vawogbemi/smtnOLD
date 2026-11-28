import { ActionIcon, Anchor, Badge, Button, Group, Modal, Stack, Text, Title } from "@mantine/core";
import { IconArrowLeft, IconArrowRight, IconHelpCircle } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";

const AUTO_SHOW_KEY = "smtn-help-guide-until-v4";
const LAST_ACTIVITY_KEY = "smtn-help-guide-last-activity-v1";
const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;
const FOUR_HOURS = 4 * 60 * 60 * 1000;

type GuidePage = { title: string; image: string; alt: string; text: string; to: string; link: string; external?: boolean; devOnly?: boolean };

const pages: GuidePage[] = [
  { title: "A refreshed SMTN Cargo", image: "whats-home.jpg", alt: "SMTN Cargo public homepage", text: "The public site has a new ticket-and-tag look, a photo-led home page, and phone-friendly navigation. Customers can find tracking and drop-off options more easily.", to: "/", link: "Open the public site", external: true },
  { title: "Staff sign-in and dashboard", image: "whats-new-order.jpg", alt: "Staff order creation form", text: "Staff now sign in with a shared password and work in the rebuilt Cloudflare dashboard. Create an order to generate its shipment reference and enter box sizes and weights for handling and courier quotes.", to: "/dashboard/shipments/new", link: "Create an order" },
  { title: "Find any shipment quickly", image: "whats-shipment-search.jpg", alt: "Shipment details search in the staff dashboard", text: "Search by customer name, phone, reference, contents, staff note, or box number. Phone numbers can be tapped or clicked to copy them.", to: "/dashboard/shipments", link: "Search shipments" },
  { title: "Import a manifest", image: "whats-import.jpg", alt: "Manifest upload screen in the SMTN Cargo staff dashboard", text: "Upload a DOCX, PDF, or CSV manifest. Review the detected rows, map its columns, select the route, correct any missing details, and import only the rows marked Ready.", to: "/dashboard/import", link: "Open Import" },
  { title: "Update an order’s receiver", image: "whats-receiver-edit.jpg", alt: "Receiver details edit form", text: "Open a shipment reference to correct its receiver name, phone, and email. The shipment manifest also shows each box’s dimensions.", to: "/dashboard/shipments", link: "Open shipments" },
  { title: "Book a courier right from the reference", image: "whats-order-reference.jpg", alt: "Staff order reference page where a courier booking can be started", text: "Staff can now start a courier booking from an order reference without waiting for the customer to submit a delivery request. Use the prominent Book a delivery button in the Delivery card, enter the destination, compare available rates, and buy the label.", to: "/dashboard/shipments", link: "Open shipment references" },
  { title: "Print labels and review print history", image: "whats-label-history.jpg", alt: "Shipment label history and print controls", text: "Print one box label, every label, or only labels not printed before. Labels leave box contents off the printed label; staff can review print counts and the latest print time.", to: "/dashboard/shipments", link: "Open shipments" },
  { title: "Customer accounts and self-service", image: "whats-customer-account.jpg", alt: "Customer account sign-in page", text: "Customers can sign in to view their orders, manage receivers, open tracking and pickup passes, and start a drop-off request. The screens are designed for phones.", to: "/account", link: "Open customer sign-in" },
  { title: "Review customer drop-offs", image: "whats-dropoffs.jpg", alt: "Staff drop-off request review queue", text: "New drop-offs arrive in a staff approval queue with parcel details and box sizes. Review the request, approve it into a shipment order, or decline it; the QR poster is available to print.", to: "/dashboard/dropoffs", link: "Open drop-offs" },
  { title: "Customers can request delivery", image: "whats-tracking-delivery.jpg", alt: "Customer tracking page with a delivery request option", text: "From a tracking page, a customer can request a courier, Uber, or SMTN driver and provide their delivery address and phone number. The request appears in the staff Deliveries queue.", to: "/dashboard/deliveries", link: "Open deliveries" },
  { title: "Book courier delivery", image: "whats-deliveries.jpg", alt: "Staff Deliveries page showing the current request queue", text: "For a delivery request, staff can review the address and parcel sizes, compare Shippo rates, then buy a label and save its tracking details. The live queue is empty in this screenshot. Shippo booking is configured for Toronto; Lagos courier service is not configured. Live labels charge the Shippo account.", to: "/dashboard/deliveries", link: "Open deliveries" },
  { title: "Localhost is test-only", image: "whats-local-only.jpg", alt: "Local test-only page directing staff to smtncargo.com", text: "Localhost cannot save real cargo records. Attempts to create records show a message with a link to the live site. Use smtncargo.com for all customer and shipment work.", to: "https://smtncargo.com", link: "Open the live site", external: true, devOnly: true },
];

/** A visual feature tour shown after four idle hours during its first two weeks. */
export function HelpGuide() {
  const [opened, setOpened] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    let timer = 0;
    try {
      const stored = localStorage.getItem(AUTO_SHOW_KEY);
      const now = Date.now();
      let expiresAt = stored === null ? 0 : Number(stored);
      if (stored === null || !Number.isFinite(expiresAt)) {
        expiresAt = now + TWO_WEEKS;
        localStorage.setItem(AUTO_SHOW_KEY, String(expiresAt));
      }
      if (expiresAt <= now) return;

      let lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
      if (!Number.isFinite(lastActivity) || lastActivity <= 0) {
        lastActivity = now;
        localStorage.setItem(LAST_ACTIVITY_KEY, String(lastActivity));
      }

      const schedule = () => {
        window.clearTimeout(timer);
        if (Date.now() >= expiresAt) return;
        const remaining = FOUR_HOURS - (Date.now() - lastActivity);
        if (remaining <= 0) setOpened(true);
        else timer = window.setTimeout(() => setOpened(true), remaining);
      };

      let lastWrite = 0;
      const recordActivity = () => {
        const activityAt = Date.now();
        if (activityAt - lastWrite < 10_000) return;
        lastWrite = activityAt;
        lastActivity = activityAt;
        localStorage.setItem(LAST_ACTIVITY_KEY, String(activityAt));
        schedule();
      };
      const syncActivity = (event: StorageEvent) => {
        if (event.key !== LAST_ACTIVITY_KEY || !event.newValue) return;
        const nextActivity = Number(event.newValue);
        if (Number.isFinite(nextActivity)) {
          lastActivity = nextActivity;
          schedule();
        }
      };

      schedule();
      const events = ["pointerdown", "keydown", "touchstart", "scroll", "mousemove"] as const;
      events.forEach((event) => window.addEventListener(event, recordActivity, { passive: true }));
      window.addEventListener("storage", syncActivity);
      return () => {
        window.clearTimeout(timer);
        events.forEach((event) => window.removeEventListener(event, recordActivity));
        window.removeEventListener("storage", syncActivity);
      };
    } catch {
      // Keep the guide available through the Help button if storage is unavailable.
    }
  }, []);

  const tourPages = import.meta.env.DEV ? pages : pages.filter((page) => !page.devOnly);
  const active = tourPages[pageIndex];
  const destination = active.external
    ? <Anchor href={active.to} target="_blank" rel="noopener noreferrer" size="sm" mt={8} display="inline-block">{active.link} ↗</Anchor>
    : <Anchor component={Link} to={active.to} size="sm" mt={8} display="inline-block">{active.link} ↗</Anchor>;

  return (
    <>
      <ActionIcon className="help-guide-button" variant="filled" color="smtn" size="lg" radius="xl" aria-label="Open help and feature tour" title="Help and feature tour" onClick={() => setOpened(true)}>
        <IconHelpCircle size={21} />
      </ActionIcon>
      <Modal opened={opened} onClose={() => setOpened(false)} title={<Title order={2} fz="h3">What’s new</Title>} centered size="xl" closeOnClickOutside closeOnEscape={false} closeButtonProps={{ "aria-label": "Close guide and continue" }} overlayProps={{ backgroundOpacity: 0.6, blur: 2 }}>
        <Stack gap="md">
          <img className="whats-new-screenshot" src={`/screenshots/${active.image}`} alt={active.alt} />
          <div>
            <Group gap="xs"><Badge color="smtn" variant="light">NEW</Badge><Title order={3} fz="md">{active.title}</Title></Group>
            <Text size="sm" mt={6} maw={720}>{active.text}</Text>
            {destination}
          </div>
          <Group justify="space-between">
            <Button variant="default" leftSection={<IconArrowLeft size={16} />} disabled={pageIndex === 0} onClick={() => setPageIndex((index) => Math.max(0, index - 1))}>Previous</Button>
            <Text size="sm" c="dimmed">{pageIndex + 1} of {tourPages.length}</Text>
            {pageIndex < tourPages.length - 1 ? <Button rightSection={<IconArrowRight size={16} />} onClick={() => setPageIndex((index) => Math.min(tourPages.length - 1, index + 1))}>Next</Button> : <Button onClick={() => setOpened(false)}>Done</Button>}
          </Group>
          {import.meta.env.DEV && (
            <section className="local-guide-note">
              <Title order={3} fz="sm">Using localhost?</Title>
              <Text size="sm" mt={4}>Localhost is for testing only. It cannot save real order, customer, drop-off, or delivery records. Use <Anchor href="https://smtncargo.com" target="_blank" rel="noopener noreferrer">smtncargo.com</Anchor> for live work.</Text>
            </section>
          )}
        </Stack>
      </Modal>
    </>
  );
}
