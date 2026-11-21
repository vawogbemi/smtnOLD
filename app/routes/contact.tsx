import { Anchor, Container, Group, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { CONTACT_EMAIL, HOURS, OFFICES, PublicPage } from "~/components/site";
import type { Route } from "./+types/contact";

export const meta: Route.MetaFunction = () => [{ title: "Contact — SMTN Cargo" }];

export default function Contact() {
  return (
    <PublicPage>
      <Container size="lg" py={{ base: 40, sm: 72 }}>
        <Stack gap={8} mb={40}>
          <Title order={1} fz={{ base: 34, sm: 44 }}>
            Contact
          </Title>
          <Text className="muted" fz="lg">
            {HOURS}. Email{" "}
            <Anchor href={`mailto:${CONTACT_EMAIL}`} fw={700}>
              {CONTACT_EMAIL}
            </Anchor>
            .
          </Text>
        </Stack>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing={24}>
          {OFFICES.map((office) => (
            <div key={office.code} className="label">
              <div className="label-band">
                <span>{office.city}</span>
                <span className="wide" style={{ fontWeight: 900 }}>
                  {office.code}
                </span>
              </div>
              <Stack p={24} gap="md">
                <Text fw={800} fz="xl">
                  {office.name}
                </Text>
                <Text fz="lg">{office.address}</Text>
                <Group gap="xl">
                  <Anchor href={`tel:${office.tel}`} fw={800} fz="lg">
                    {office.phone}
                  </Anchor>
                  <Anchor
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(office.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    fw={600}
                  >
                    Get directions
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
