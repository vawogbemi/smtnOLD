import { Group, NumberInput, SegmentedControl, SimpleGrid, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { CITY } from "~/lib/format";
import {
  chargeableWeight,
  formatMoney,
  quoteAir,
  quoteOcean,
  volumetricWeight,
} from "~/lib/pricing";
import type { City, Method } from "~/lib/types";

type Lane = `${City}-${City}-${Method}`;

const LANE_OPTIONS: { value: Lane; label: string }[] = [
  { value: "toronto-lagos-air", label: "Toronto → Lagos, air" },
  { value: "toronto-lagos-ocean", label: "Toronto → Lagos, barrel" },
  { value: "lagos-toronto-air", label: "Lagos → Toronto, air" },
];

/** Prices update as you type; nothing is sent anywhere. */
export function QuoteCalculator() {
  const [lane, setLane] = useState<Lane>("toronto-lagos-air");
  const [weight, setWeight] = useState<number | string>(8);
  const [dims, setDims] = useState({ length: 18, width: 14, height: 12 });
  const [barrels, setBarrels] = useState({ small: 1, large: 0 });
  const [from, to, method] = lane.split("-") as [City, City, Method];

  const volumetric = volumetricWeight(dims.length, dims.width, dims.height);
  const chargeable = chargeableWeight({ ...dims, weight: Number(weight) || 0 });
  const quote =
    method === "air" ? quoteAir(from, to, chargeable) : quoteOcean(from, to, barrels.small, barrels.large);

  return (
    <div className="label" style={{ borderColor: "var(--line)" }}>
      <div style={{ padding: 20 }}>
        <SegmentedControl
          fullWidth
          value={lane}
          onChange={(v) => setLane(v as Lane)}
          data={LANE_OPTIONS}
          styles={{ label: { whiteSpace: "normal", lineHeight: 1.25, padding: "8px 6px" } }}
        />
        <Stack gap="md" mt="lg">
          {method === "air" ? (
            <>
              <NumberInput
                label="Actual weight"
                suffix=" kg"
                min={0}
                max={2000}
                value={weight}
                onChange={setWeight}
              />
              <SimpleGrid cols={3} spacing="sm">
                {(["length", "width", "height"] as const).map((key) => (
                  <NumberInput
                    key={key}
                    label={key[0].toUpperCase() + key.slice(1)}
                    suffix=" in"
                    min={0}
                    max={200}
                    value={dims[key]}
                    onChange={(v) => setDims((d) => ({ ...d, [key]: Number(v) || 0 }))}
                  />
                ))}
              </SimpleGrid>
              <Text fz="sm" className="muted">
                Size weight is {volumetric} kg (L × W × H ÷ 366). You pay for whichever is heavier:{" "}
                <strong>{chargeable} kg</strong>.
              </Text>
            </>
          ) : (
            <SimpleGrid cols={2} spacing="sm">
              <NumberInput
                label="Small barrels"
                min={0}
                max={50}
                value={barrels.small}
                onChange={(v) => setBarrels((b) => ({ ...b, small: Number(v) || 0 }))}
              />
              <NumberInput
                label="Large barrels"
                min={0}
                max={50}
                value={barrels.large}
                onChange={(v) => setBarrels((b) => ({ ...b, large: Number(v) || 0 }))}
              />
            </SimpleGrid>
          )}
        </Stack>
      </div>
      <div className="label-band" style={{ borderRadius: 0 }}>
        <span>Estimate</span>
        <span className="wide" style={{ fontWeight: 900 }}>
          {CITY[from].code} → {CITY[to].code}
        </span>
      </div>
      <Group justify="space-between" align="flex-end" p={20} gap="md">
        <div>
          <Text className="wide num" fw={900} fz={40} lh={1} aria-live="polite">
            {formatMoney(quote.shipping, quote.currency)}
          </Text>
          <Text fz="sm" className="muted" mt={6}>
            {quote.detail || "Add a barrel to see a price."}
          </Text>
        </div>
        {quote.clearance > 0 && (
          <div style={{ textAlign: "right" }}>
            <Text fw={800} fz="lg" className="num">
              + {formatMoney(quote.clearance, quote.clearanceCurrency)}
            </Text>
            <Text fz="sm" className="muted">
              customs clearance, paid in Toronto
            </Text>
          </div>
        )}
      </Group>
    </div>
  );
}
