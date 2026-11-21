import { Badge, Group, Select, Text, TextInput } from "@mantine/core";
import { IconPlane, IconShip } from "@tabler/icons-react";
import { useState } from "react";
import { CITY, STATUSES, statusColor, statusLabel } from "~/lib/format";
import type { City, Method } from "~/lib/types";

export function RouteText({ from, to, size = "md" }: { from: City; to: City; size?: "sm" | "md" | "lg" }) {
  const fz = { sm: "sm", md: "md", lg: "xl" }[size];
  return (
    <Text component="span" fw={800} fz={fz} className="wide" style={{ whiteSpace: "nowrap" }}>
      {CITY[from].code}
      <Text component="span" c="amber.6" mx={6} inherit>
        →
      </Text>
      {CITY[to].code}
    </Text>
  );
}

export function MethodIcon({ method, size = 18 }: { method: Method; size?: number }) {
  return method === "air" ? (
    <IconPlane size={size} stroke={1.8} aria-label="Air" />
  ) : (
    <IconShip size={size} stroke={1.8} aria-label="Ocean" />
  );
}

export function StatusBadge({ status, staff = true }: { status: number; staff?: boolean }) {
  return (
    <Badge color={statusColor(status)} variant="light">
      {statusLabel(status, staff)}
    </Badge>
  );
}

export function PaidBadge({ paid }: { paid: boolean }) {
  return (
    <Badge color={paid ? "green" : "red"} variant={paid ? "light" : "outline"}>
      {paid ? "Paid" : "Unpaid"}
    </Badge>
  );
}

/** The tracking rail: five stops, filled up to the current one. */
export function ProgressRail({ status, to }: { status: number; to: City }) {
  const progress = `${(Math.min(status, 4) / 4) * 80}%`;
  return (
    <div className="rail" style={{ ["--progress" as string]: progress }} role="list">
      <div className="fill" aria-hidden />
      {STATUSES.map((step) => (
        <div
          key={step.value}
          className="stop"
          role="listitem"
          data-done={step.value < status || (status === 4 && step.value === 4)}
          data-current={step.value === status && status < 4}
          aria-current={step.value === status ? "step" : undefined}
        >
          <div className="dot" />
          <div>
            <Text fw={700} fz="sm">
              {step.label}
            </Text>
            <Text fz="xs" className="muted">
              {step.description(to)}
            </Text>
          </div>
        </div>
      ))}
    </div>
  );
}

const COUNTRIES = [
  { value: "+1", label: "🇨🇦 +1" },
  { value: "+234", label: "🇳🇬 +234" },
  { value: "+44", label: "🇬🇧 +44" },
  { value: "+1US", label: "🇺🇸 +1" },
];

/** Country code plus local number, reported as one +E.164 string. */
export function PhoneField({
  label,
  value,
  onChange,
  defaultCountry = "+1",
  error,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  defaultCountry?: string;
  error?: React.ReactNode;
  required?: boolean;
}) {
  const initial = COUNTRIES.find((c) => value.startsWith(c.value.replace("US", "")) && c.value !== "+1US");
  const [country, setCountry] = useState(initial?.value ?? defaultCountry);
  const code = country.replace("US", "");
  const local = value.startsWith(code) ? value.slice(code.length) : value.replace(/^\+/, "");
  const emit = (nextCountry: string, nextLocal: string) => {
    const digits = nextLocal.replace(/\D/g, "").replace(/^0+/, "");
    onChange(digits ? `${nextCountry.replace("US", "")}${digits}` : "");
  };
  return (
    <Group gap={8} align="flex-start" wrap="nowrap">
      <Select
        label="Country"
        data={COUNTRIES}
        value={country}
        w={112}
        onChange={(next) => {
          if (!next) return;
          setCountry(next);
          emit(next, local);
        }}
        comboboxProps={{ withinPortal: true }}
      />
      <TextInput
        style={{ flex: 1 }}
        label={label}
        required={required}
        inputMode="tel"
        autoComplete="tel-national"
        value={local}
        error={error}
        onChange={(e) => emit(country, e.currentTarget.value)}
        placeholder={code === "+234" ? "803 000 0000" : "416 555 0100"}
      />
    </Group>
  );
}
