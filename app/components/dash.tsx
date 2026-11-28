import { CopyButton, Group, Stack, Text, Title, Tooltip, UnstyledButton } from "@mantine/core";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { formatPhone } from "~/lib/format";
import { formatMoney, shippingCurrency, clearanceCurrency } from "~/lib/pricing";
import type { City } from "~/lib/types";

/** A phone number that copies itself (as +<country><digits>) when clicked. */
export function CopyPhone({ phone, who }: { phone: string; who: string }) {
  return (
    <CopyButton value={phone} timeout={1500}>
      {({ copied, copy }) => (
        <Tooltip label={copied ? "Copied" : "Copy"} opened={copied ? true : undefined} color={copied ? "teal" : undefined} position="right" withArrow openDelay={300}>
          <UnstyledButton className="copy-phone num" onClick={copy} data-copied={copied || undefined} aria-label={`Copy ${who}'s phone number, ${phone}`}>
            <span>{formatPhone(phone)}</span>
            {copied ? <IconCheck size={13} aria-hidden /> : <IconCopy size={13} aria-hidden />}
          </UnstyledButton>
        </Tooltip>
      )}
    </CopyButton>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <Group justify="space-between" align="flex-end" mb={24} gap="md">
      <Stack gap={4}>
        <Title order={1} fz={{ base: 26, sm: 32 }}>
          {title}
        </Title>
        {description && <Text className="muted">{description}</Text>}
      </Stack>
      {actions && <Group gap="sm">{actions}</Group>}
    </Group>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="surface stat">
      <Text fz="sm" fw={600} className="muted">
        {label}
      </Text>
      <div className="value wide num">{value}</div>
      {hint && (
        <Text fz="xs" className="muted" mt={4}>
          {hint}
        </Text>
      )}
    </div>
  );
}

/** Amount owed on an order, in each office's currency. */
export function Owed({
  shipping,
  clearance,
  from,
  to,
}: {
  shipping: number;
  clearance: number;
  from: City;
  to: City;
}) {
  return (
    <Text component="span" className="num" fz="sm">
      {formatMoney(shipping, shippingCurrency(from))}
      {clearance > 0 && <Text component="span" className="muted" inherit>{` + ${formatMoney(clearance, clearanceCurrency(to))}`}</Text>}
    </Text>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <Stack align="center" py={64} gap={6} className="surface">
      <Text fw={800} fz="lg">
        {title}
      </Text>
      {children && (
        <Text className="muted" ta="center" maw={380}>
          {children}
        </Text>
      )}
    </Stack>
  );
}
