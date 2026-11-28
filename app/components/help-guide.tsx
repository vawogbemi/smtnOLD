import { ActionIcon, Anchor, Modal, Stack, Text, Title } from "@mantine/core";
import { IconHelpCircle } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";

const AUTO_SHOW_KEY = "smtn-help-guide-until-v1";
const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;

/** A short feature tour that is shown on each dashboard visit for its first two weeks. */
export function HelpGuide() {
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(AUTO_SHOW_KEY);
      const now = Date.now();
      if (stored === null) {
        localStorage.setItem(AUTO_SHOW_KEY, String(now + TWO_WEEKS));
        setOpened(true);
      } else if (Number(stored) > now) {
        setOpened(true);
      }
    } catch {
      // Keep the guide available through the Help button if storage is unavailable.
    }
  }, []);

  return (
    <>
      <ActionIcon
        className="help-guide-button"
        variant="filled"
        color="smtn"
        size="lg"
        radius="xl"
        aria-label="Open help and feature tour"
        title="Help and feature tour"
        onClick={() => setOpened(true)}
      >
        <IconHelpCircle size={21} />
      </ActionIcon>
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={<Title order={2} fz="h3">SMTN Cargo quick guide</Title>}
        centered
        size="lg"
        closeOnClickOutside={false}
        closeOnEscape={false}
        closeButtonProps={{ "aria-label": "Close guide and continue" }}
        overlayProps={{ backgroundOpacity: 0.6, blur: 2 }}
      >
        <Stack gap="lg">
          <Text c="dimmed">
            A quick tour of the tools staff and customers use. Close this guide with the <strong>×</strong> in the top
            corner to continue. It will appear again on dashboard visits for the next 14 days.
          </Text>

          <section>
            <Title order={3} fz="md">Create and find references</Title>
            <Text size="sm" mt={4}>
              Use <strong>New order</strong> to create a reference. On a shipment page, search by name, phone, reference,
              contents, staff note, or box number. Click a phone number to copy it.
            </Text>
            <Anchor component={Link} to="/dashboard/shipments" size="sm" mt={6}>
              Open shipments
            </Anchor>
          </section>

          <section>
            <Title order={3} fz="md">Print and track labels</Title>
            <Text size="sm" mt={4}>
              From an order or shipment, print one box label, all labels, or only labels not printed before. The Labels
              tab shows print counts and last print times.
            </Text>
          </section>

          <section>
            <Title order={3} fz="md">Update a receiver</Title>
            <Text size="sm" mt={4}>
              Open an order reference to review or correct the receiver’s name, phone, and email before the customer
              picks up their parcel.
            </Text>
          </section>

          <section>
            <Title order={3} fz="md">Customer drop-offs</Title>
            <Text size="sm" mt={4}>
              Customers can start a drop-off from <Anchor href="/form" target="_blank">the drop-off form</Anchor>.
              Staff review requests in the Drop-offs queue, then approve them into real shipment orders.
            </Text>
            <Anchor component={Link} to="/dashboard/dropoffs" size="sm" mt={6}>
              Open drop-offs
            </Anchor>
          </section>

          <section>
            <Title order={3} fz="md">Customer accounts and delivery requests</Title>
            <Text size="sm" mt={4}>
              Customers can sign in at <Anchor href="/account" target="_blank">their account</Anchor> to view references.
              On a tracking page opened with a reference, they can choose <strong>Request delivery</strong>; staff see it
              under Deliveries.
            </Text>
            <Anchor component={Link} to="/dashboard/deliveries" size="sm" mt={6}>
              Open deliveries
            </Anchor>
          </section>

          <section>
            <Title order={3} fz="md">Book a Toronto courier</Title>
            <Text size="sm" mt={4}>
              In Deliveries, choose <strong>Book courier</strong>, check the address and box sizes, compare Shippo rates,
              then buy a label. Live bookings charge the Shippo account. Lagos courier bookings are not set up yet.
            </Text>
          </section>

          <section className="local-guide-note">
            <Title order={3} fz="md">Working locally?</Title>
            <Text size="sm" mt={4}>
              Localhost is for testing only. It cannot save shipment, customer, drop-off, or delivery records. Use
              smtncargo.com for real work.
            </Text>
          </section>

        </Stack>
      </Modal>
    </>
  );
}
