// Runs in the browser only: builds PDFs for printing.

import type { Box, Order, Shipment } from "./types";
import { CITY, METHOD, referenceCode, statusLabel } from "./format";
import type { Label } from "./labels";
import { clearanceCurrency, formatMoney, shippingCurrency } from "./pricing";

/**
 * 4 × 6 in thermal labels, one page per label, each with a tracking QR code.
 * `labels` can span several orders of the same shipment.
 */
export async function printLabels(
  shipment: Shipment,
  orders: Order[],
  labels: Label[],
  appUrl: string,
  fileName: string,
) {
  const [{ jsPDF }, QRCode] = await Promise.all([import("jspdf"), import("qrcode")]);
  const W = 4;
  const H = 6;
  const doc = new jsPDF({ orientation: "portrait", unit: "in", format: [W, H] });
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const pages = labels.flatMap((piece) => {
    const order = orderById.get(piece.orderId);
    return order ? [{ piece, order }] : [];
  });
  const qrByOrder = new Map<number, string>();
  for (const { order } of pages) {
    if (qrByOrder.has(order.id)) continue;
    qrByOrder.set(order.id, await QRCode.toDataURL(`${appUrl}/tracking/${order.id}`, { margin: 0, width: 360, errorCorrectionLevel: "M" }));
  }

  pages.forEach(({ piece, order }, i) => {
    const qr = qrByOrder.get(order.id) ?? "";
    if (i > 0) doc.addPage([W, H], "portrait");
    doc.setLineWidth(0.02);

    // Route band
    doc.setFillColor(0, 0, 0);
    doc.rect(0, 0, W, 0.7, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(26);
    doc.text(`${CITY[shipment.from].code}  >  ${CITY[shipment.to].code}`, 0.22, 0.48);
    doc.setFontSize(9);
    doc.text(METHOD[shipment.method].toUpperCase(), W - 0.22, 0.45, { align: "right" });

    // From
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text("FROM", 0.22, 0.95);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(fit(order.sender?.name ?? "", 34), 0.22, 1.13);
    doc.setFont("helvetica", "normal");
    doc.text(order.sender?.phone ?? "", 0.22, 1.3);

    doc.line(0, 1.48, W, 1.48);

    // To
    doc.setFontSize(8);
    doc.text("TO", 0.22, 1.72);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text(fit(order.receiver?.name ?? "", 22), 0.22, 2.05);
    doc.setFontSize(13);
    doc.setFont("helvetica", "normal");
    doc.text(order.receiver?.phone ?? "", 0.22, 2.32);

    doc.line(0, 2.55, W, 2.55);

    // Reference + QR
    doc.setFontSize(8);
    doc.text("REFERENCE", 0.22, 2.82);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(30);
    doc.text(referenceCode(order.id), 0.22, 3.25);
    doc.setFont("helvetica", "normal");
    // Contents are deliberately left off: a box label shouldn't advertise what's inside.
    doc.setFontSize(8);
    doc.text("Scan to track", 0.22, 3.5);
    doc.addImage(qr, "PNG", W - 1.62, 2.72, 1.4, 1.4);

    doc.line(0, 4.3, W, 4.3);

    // Box number, big
    doc.setFontSize(8);
    doc.text(piece.kind === "box" ? "BOX" : "PIECE", 0.22, 4.55);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(64);
    doc.text(piece.display, 0.2, 5.45);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(piece.detail, W - 0.22, 5.45, { align: "right" });
    doc.text(`Shipment ${shipment.id}`, W - 0.22, 4.55, { align: "right" });
  });

  doc.save(fileName);
}

/** Landscape manifest for a whole shipment. */
export async function printManifest(shipment: Shipment, orders: Order[], boxes: Box[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(
    `Manifest · Shipment ${shipment.id} · ${CITY[shipment.from].name} to ${CITY[shipment.to].name} · ${METHOD[shipment.method]}`,
    14,
    16,
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `${statusLabel(shipment.status, true)} · ${shipment.packages} packages · printed ${new Date().toLocaleString("en-CA")}`,
    14,
    22,
  );

  const boxesByOrder = new Map<number, Box[]>();
  for (const b of boxes) boxesByOrder.set(b.orderId, [...(boxesByOrder.get(b.orderId) ?? []), b]);
  const air = shipment.method === "air";
  const dims = (b: Box) =>
    b.length || b.width || b.height ? `${b.length} × ${b.width} × ${b.height} in` : "not measured";

  // One line per box: number, L × W × H in inches, actual weight.
  const boxLines = (list: Box[]) =>
    list
      .sort((a, b) => a.number - b.number)
      .map((b) => `#${String(b.number).padEnd(4)} ${dims(b).padEnd(17)} ${b.weight} kg`)
      .join("\n");

  const totalBoxes = boxes.length;
  const totalKg = boxes.reduce((sum, b) => sum + (b.weight || 0), 0);

  autoTable(doc, {
    startY: 28,
    head: [[
      "Ref",
      air ? "Boxes: number, L × W × H, weight" : "Barrels",
      "Sender",
      "Receiver",
      "Contents",
      "Notes",
      air ? "Charged kg" : "",
      "Balance",
    ]],
    body: orders.map((o) => {
      const list = boxesByOrder.get(o.id) ?? [];
      return [
        referenceCode(o.id),
        air ? (list.length ? boxLines(list) : `${o.packages} (no box details)`) : `${o.small} small, ${o.large} large`,
        `${o.sender?.name ?? ""}\n${o.sender?.phone ?? ""}`,
        `${o.receiver?.name ?? ""}\n${o.receiver?.phone ?? ""}`,
        o.description,
        o.notes,
        air ? String(o.totalWeight) : "",
        o.paid
          ? "Paid"
          : [
              formatMoney(o.shipping, shippingCurrency(shipment.from)),
              o.clearance ? `+ ${formatMoney(o.clearance, clearanceCurrency(shipment.to))}` : "",
            ]
              .filter(Boolean)
              .join(" "),
      ];
    }),
    foot: air
      ? [["Total", `${totalBoxes} boxes · ${Math.round(totalKg * 10) / 10} kg actual`, "", "", "", "", String(orders.reduce((s, o) => s + o.totalWeight, 0)), ""]]
      : undefined,
    showFoot: "lastPage",
    styles: { fontSize: 8.5, cellPadding: 2.2, valign: "top" },
    headStyles: { fillColor: [0, 0, 0] },
    footStyles: { fillColor: [232, 240, 252], textColor: [0, 0, 0] },
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 16 },
      1: { cellWidth: air ? 62 : 30, font: "courier", fontSize: 8 },
      4: { cellWidth: 48 },
      5: { cellWidth: 38 },
      6: { cellWidth: 18, halign: "right" },
    },
  });
  doc.save(`manifest-shipment-${shipment.id}.pdf`);
}

function fit(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
