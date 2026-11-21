import { Anchor, Box, Button, Container, Group, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { Form, Link } from "react-router";
import { QuoteCalculator } from "~/components/QuoteCalculator";
import { HOURS, OFFICES, PublicPage } from "~/components/site";
import { formatMoney } from "~/lib/pricing";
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

const STEPS = [
  {
    title: "Drop off",
    body: "Bring your boxes or barrels to our Mississauga or Lagos office. We weigh, measure and label every piece.",
  },
  {
    title: "Get your reference",
    body: "We email you a reference number. It's your tracking number and your pickup ticket.",
  },
  {
    title: "Follow it",
    body: "Check where it is anytime. We email you again the moment it's ready for pickup.",
  },
  {
    title: "Pick up",
    body: "Show your pickup pass at the destination office, or ask us to deliver it.",
  },
];

export default function Home() {
  return (
    <PublicPage>
      <section className="hero">
        <Container size="lg" py={{ base: 56, sm: 96 }} pos="relative" style={{ zIndex: 1 }}>
          <Stack gap={28}>
            <h1 className="route-code wide" aria-label="Toronto to Lagos and back">
              <span>YYZ</span>
              <span className="arrow" aria-hidden>
                ⇄
              </span>
              <span>LOS</span>
            </h1>
            <Text fz={{ base: "lg", sm: 22 }} maw={560} c="#e6e6e6" lh={1.45}>
              Parcels and barrels between Toronto and Lagos, by air and sea, since 2010.
            </Text>
            <Form method="get" action="/tracking" className="hero-track" role="search">
              <label htmlFor="hero-ref" className="sr-only" style={{ position: "absolute", left: -9999 }}>
                Reference number
              </label>
              <input
                id="hero-ref"
                name="ref"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Reference number, e.g. 1417"
                required
              />
              <Button type="submit" size="md" color="smtn">
                Track
              </Button>
            </Form>
            <Group gap="lg">
              <Button component={Link} to="/form" variant="white" color="dark" size="sm">
                Fill in your drop-off form
              </Button>
              <Anchor component={Link} to="/pricing" c="white" fw={600} underline="always">
                See prices
              </Anchor>
              <Anchor component={Link} to="/contact" c="white" fw={600} underline="always">
                Find an office
              </Anchor>
            </Group>
          </Stack>
        </Container>
      </section>

      <Container size="lg" className="section">
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing={48}>
          <Stack gap="md">
            <Title order={2} fz={{ base: 28, sm: 36 }}>
              What will it cost?
            </Title>
            <Text className="muted" maw={460} fz="lg">
              Air cargo is priced by the kilogram. Big, light boxes are priced by size instead, so
              measure before you pack.
            </Text>
            <Stack gap={10} mt="sm">
              <PriceLine label="Toronto → Lagos by air" value={`from ${formatMoney(11, "CAD")}/kg`} />
              <PriceLine label="Lagos → Toronto by air" value={`from ${formatMoney(5500, "NGN")}/kg`} />
              <PriceLine label="Ocean barrel to Lagos" value={`${formatMoney(300, "CAD")} small, ${formatMoney(380, "CAD")} large`} />
            </Stack>
            <Anchor component={Link} to="/pricing" fw={700} mt="xs">
              Full price list
            </Anchor>
          </Stack>
          <QuoteCalculator />
        </SimpleGrid>
      </Container>

      <Box style={{ background: "var(--surface)", borderBlock: "1px solid var(--line)" }}>
        <Container size="lg" className="section">
          <Title order={2} fz={{ base: 28, sm: 36 }} mb={36}>
            How shipping with us works
          </Title>
          <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing={32}>
            {STEPS.map((step, i) => (
              <Stack key={step.title} gap={8}>
                <Text className="wide num" fw={900} fz={44} lh={1} c="smtn.6">
                  {i + 1}
                </Text>
                <Text fw={800} fz="lg">
                  {step.title}
                </Text>
                <Text className="muted">{step.body}</Text>
              </Stack>
            ))}
          </SimpleGrid>
        </Container>
      </Box>

      <Container size="lg" className="section">
        <Group justify="space-between" align="flex-end" mb={28}>
          <Title order={2} fz={{ base: 28, sm: 36 }}>
            Two offices, one route
          </Title>
          <Text className="muted">{HOURS}</Text>
        </Group>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing={24}>
          {OFFICES.map((office) => (
            <div key={office.code} className="label">
              <div className="label-band">
                <span>{office.name}</span>
                <span className="wide" style={{ fontWeight: 900 }}>
                  {office.code}
                </span>
              </div>
              <Stack p={20} gap={6}>
                <Text fz="lg" fw={700}>
                  {office.address}
                </Text>
                <Group gap="lg" mt={6}>
                  <Anchor href={`tel:${office.tel}`} fw={700}>
                    {office.phone}
                  </Anchor>
                  <Anchor
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(office.address)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Directions
                  </Anchor>
                </Group>
              </Stack>
            </div>
          ))}
        </SimpleGrid>
      </Container>
    </PublicPage>
  );
}

function PriceLine({ label, value }: { label: string; value: string }) {
  return (
    <Group justify="space-between" py={10} style={{ borderBottom: "1px solid var(--line)" }} wrap="nowrap">
      <Text fw={600}>{label}</Text>
      <Text fw={800} className="num" ta="right">
        {value}
      </Text>
    </Group>
  );
}
