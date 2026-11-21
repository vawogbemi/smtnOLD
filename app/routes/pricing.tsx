import { Container, Group, SimpleGrid, Stack, Table, Text, Title } from "@mantine/core";
import { QuoteCalculator } from "~/components/QuoteCalculator";
import { MethodIcon } from "~/components/shipping";
import { PublicPage } from "~/components/site";
import { CITY, METHOD } from "~/lib/format";
import { LANES, formatMoney, type Lane } from "~/lib/pricing";
import type { Route } from "./+types/pricing";

export const meta: Route.MetaFunction = () => [
  { title: "Prices — SMTN Cargo" },
  { name: "description", content: "Air cargo and ocean barrel prices between Toronto and Lagos." },
];

function tierRange(tiers: { fromKg: number }[], i: number) {
  const next = tiers[i + 1];
  if (!next) return `${tiers[i].fromKg} kg and up`;
  if (tiers[i].fromKg === 0) return `Under ${next.fromKg} kg`;
  return `${tiers[i].fromKg}–${next.fromKg - 1} kg`;
}

function LaneTable({ lane }: { lane: Lane }) {
  if (lane.method === "ocean") {
    return (
      <Table>
        <Table.Tbody>
          <Table.Tr>
            <Table.Td>Small barrel</Table.Td>
            <Table.Td ta="right" fw={800} className="num">
              {formatMoney(lane.barrels.small, lane.currency)}
            </Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>Large barrel</Table.Td>
            <Table.Td ta="right" fw={800} className="num">
              {formatMoney(lane.barrels.large, lane.currency)}
            </Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
    );
  }
  return (
    <Stack gap="lg">
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Weight</Table.Th>
            <Table.Th ta="right">Per kg</Table.Th>
            {lane.clearance && <Table.Th ta="right">Clearance</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {lane.tiers.map((tier, i) => {
            const clearance = lane.clearance?.[i];
            return (
              <Table.Tr key={tier.fromKg}>
                <Table.Td>{tierRange(lane.tiers, i)}</Table.Td>
                <Table.Td ta="right" fw={800} className="num">
                  {formatMoney(tier.perKg, lane.currency)}
                </Table.Td>
                {lane.clearance && (
                  <Table.Td ta="right" className="num">
                    {clearance?.flat !== undefined
                      ? `${formatMoney(clearance.flat, lane.clearanceCurrency)} flat`
                      : `${formatMoney(clearance?.perKg ?? 0, lane.clearanceCurrency)}/kg`}
                  </Table.Td>
                )}
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      {lane.flatItems && (
        <div>
          <Text fw={700} mb={6}>
            Electronics, priced per item
          </Text>
          <Table>
            <Table.Tbody>
              {lane.flatItems.map((item) => (
                <Table.Tr key={item.name}>
                  <Table.Td>{item.name}</Table.Td>
                  <Table.Td ta="right" fw={800} className="num">
                    {formatMoney(item.price, lane.currency)}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </div>
      )}
    </Stack>
  );
}

export default function Pricing() {
  return (
    <PublicPage>
      <Container size="lg" py={{ base: 40, sm: 72 }}>
        <Stack gap={8} mb={40} maw={640}>
          <Title order={1} fz={{ base: 34, sm: 44 }}>
            Prices
          </Title>
          <Text className="muted" fz="lg">
            Air cargo is charged on the heavier of the actual weight and the size weight (length × width
            × height in inches, divided by 366). Shipping is paid where you drop off; clearance is paid where
            you pick up.
          </Text>
        </Stack>
        <SimpleGrid cols={{ base: 1, md: 3 }} spacing={32}>
          {LANES.map((lane) => (
            <div className="lane" key={`${lane.from}-${lane.to}-${lane.method}`}>
              <Group justify="space-between" mb={4}>
                <Text className="lane-code wide">
                  {CITY[lane.from].code} → {CITY[lane.to].code}
                </Text>
                <MethodIcon method={lane.method} size={22} />
              </Group>
              <Text className="muted" mb="md">
                {CITY[lane.from].name} to {CITY[lane.to].name} · {METHOD[lane.method]}
              </Text>
              <LaneTable lane={lane} />
            </div>
          ))}
        </SimpleGrid>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing={48} mt={72}>
          <Stack gap="sm">
            <Title order={2}>Work out your price</Title>
            <Text className="muted">
              This is an estimate. We confirm the final price when we weigh and measure your boxes at the office.
            </Text>
          </Stack>
          <QuoteCalculator />
        </SimpleGrid>
      </Container>
    </PublicPage>
  );
}
