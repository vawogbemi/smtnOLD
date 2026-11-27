import { Badge, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { formatDate } from "~/lib/format";
import { type Label, type LabelWithPrints, labelKey } from "~/lib/labels";
import type { Order, Shipment } from "~/lib/types";

/**
 * Makes the label PDF, then tells the current route's action which labels
 * were in it (intent "labels-printed") so their print counts go up.
 */
export function useLabelPrinter(shipment: Shipment | null, orders: Order[], appUrl: string) {
  const fetcher = useFetcher<{ labelsPrinted?: number }>();
  const [making, setMaking] = useState(false);

  useEffect(() => {
    const n = fetcher.data?.labelsPrinted;
    if (fetcher.state !== "idle" || n === undefined) return;
    notifications.show({ color: "teal", message: `${n} label${n === 1 ? "" : "s"} marked as printed` });
  }, [fetcher.state, fetcher.data]);

  const print = async (labels: Label[], fileName: string) => {
    if (!shipment || !labels.length) return;
    setMaking(true);
    try {
      const { printLabels } = await import("~/lib/pdf.client");
      await printLabels(shipment, orders, labels, appUrl, fileName);
      const form = new FormData();
      form.set("intent", "labels-printed");
      for (const label of labels) form.append("label", labelKey(label));
      fetcher.submit(form, { method: "post" });
    } catch (error) {
      notifications.show({
        color: "red",
        title: "Couldn't make the labels",
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setMaking(false);
    }
  };

  return { print, busy: making || fetcher.state !== "idle" };
}

/** "Not printed", or "Printed 2×" with the last time on hover. */
export function LabelPrintBadge({ label }: { label: Pick<LabelWithPrints, "times" | "lastPrintedAt"> }) {
  if (!label.times) {
    return (
      <Badge color="orange" variant="light">
        Not printed
      </Badge>
    );
  }
  return (
    <Tooltip label={`Last printed ${formatDate(label.lastPrintedAt, true)}`}>
      <Badge color="gray" variant="light" className="num">
        Printed {label.times}×
      </Badge>
    </Tooltip>
  );
}

/** One order's labels at a glance: all printed, none, or how many are left. */
export function OrderLabelsBadge({ labels }: { labels: LabelWithPrints[] }) {
  if (!labels.length) return null;
  const left = labels.filter((l) => !l.times).length;
  if (left === 0) {
    const last = labels.reduce<string | null>((max, l) => (l.lastPrintedAt && (!max || l.lastPrintedAt > max) ? l.lastPrintedAt : max), null);
    return (
      <Tooltip label={`Last printed ${formatDate(last, true)}`}>
        <Badge color="gray" variant="light">
          Labels printed
        </Badge>
      </Tooltip>
    );
  }
  return (
    <Badge color="orange" variant="light">
      {left === labels.length ? "Labels not printed" : `${left} of ${labels.length} labels not printed`}
    </Badge>
  );
}
