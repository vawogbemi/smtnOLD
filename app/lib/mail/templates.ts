import { CITY, boxRange, firstName, referenceCode } from "../format";
import { clearanceCurrency, formatMoney, shippingCurrency } from "../pricing";
import type { City, Order } from "../types";

export interface Email {
  subject: string;
  html: string;
  text: string;
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Table-based layout with inline styles: the only thing every inbox renders. */
function layout(opts: { preheader: string; heading: string; body: string; cta?: { label: string; href: string } }) {
  const button = opts.cta
    ? `<tr><td style="padding:8px 32px 32px"><a href="${escape(opts.cta.href)}" style="display:inline-block;background:#1766D1;color:#ffffff;font-weight:700;text-decoration:none;padding:14px 22px;border-radius:10px">${escape(opts.cta.label)}</a></td></tr>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#EEF2F7;font-family:Archivo,Helvetica,Arial,sans-serif;color:#0E1B2C">
<span style="display:none;max-height:0;overflow:hidden">${escape(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0B2A4A;padding:22px 32px;color:#ffffff;font-weight:800;font-size:18px;letter-spacing:.02em">SMTN Cargo</td></tr>
<tr><td style="padding:32px 32px 8px;font-size:24px;font-weight:800;line-height:1.25">${opts.heading}</td></tr>
<tr><td style="padding:8px 32px 16px;font-size:16px;line-height:1.6;color:#33445C">${opts.body}</td></tr>
${button}
<tr><td style="padding:20px 32px;background:#F6F8FB;font-size:13px;line-height:1.6;color:#5B6B80">SMTN International · Mississauga and Lagos<br>Replies to this email are not monitored. Call (416) 740 9716 or (090) 7863 7172.</td></tr>
</table></td></tr></table></body></html>`;
}

function detailRows(rows: [string, string][]) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:12px 0;border-collapse:collapse">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #E3E9F1;color:#5B6B80;width:42%">${escape(k)}</td><td style="padding:8px 0;border-bottom:1px solid #E3E9F1;font-weight:700">${escape(v)}</td></tr>`,
    )
    .join("")}</table>`;
}

const route = (from: City, to: City) => `${CITY[from].name} → ${CITY[to].name}`;

export function orderConfirmation(order: Order, from: City, to: City, appUrl: string): Email {
  const code = referenceCode(order.id);
  const link = `${appUrl}/tracking/${order.id}`;
  const rows: [string, string][] = [
    ["Reference", code],
    ["Route", route(from, to)],
    ["Packages", String(order.packages)],
    ["Contents", order.description],
    ["Payment", order.paid ? "Paid" : `Due: ${formatMoney(order.shipping, shippingCurrency(from))} shipping${order.clearance ? ` + ${formatMoney(order.clearance, clearanceCurrency(to))} clearance` : ""}`],
  ];
  return {
    subject: `Order ${code} received — ${route(from, to)}`,
    html: layout({
      preheader: `Track order ${code} anytime.`,
      heading: `We have your ${order.packages === 1 ? "package" : "packages"}`,
      body: `Hi ${escape(firstName(order.sender?.name) || "there")}, thanks for shipping with SMTN. Keep your reference number handy: you'll need it to track and pick up.${detailRows(rows)}`,
      cta: { label: "Track this order", href: link },
    }),
    text: `We have your packages.\n\nReference: ${code}\nRoute: ${route(from, to)}\nPackages: ${order.packages}\n\nTrack it: ${link}\n\nSMTN International`,
  };
}

export function readyForPickup(order: Order, to: City, boxes: number[], appUrl: string): Email {
  const code = referenceCode(order.id);
  const link = `${appUrl}/tracking/${order.id}/pickup`;
  const rows: [string, string][] = [
    ["Reference", code],
    ["Pick up at", `${CITY[to].office}`],
    ...(boxes.length ? [["Box numbers", boxRange(boxes)] as [string, string]] : []),
    ["Balance", order.paid ? "Nothing to pay" : "Pay at pickup — see your pickup pass"],
  ];
  return {
    subject: `Order ${code} is ready for pickup in ${CITY[to].name}`,
    html: layout({
      preheader: "Bring your pickup pass to the office.",
      heading: `Ready for pickup in ${CITY[to].name}`,
      body: `Your order has arrived. Open your pickup pass and show it at the counter.${detailRows(rows)}Office hours: 9 am – 5 pm Monday to Friday, 12 pm – 4 pm Saturday.`,
      cta: { label: "Open pickup pass", href: link },
    }),
    text: `Order ${code} is ready for pickup at our ${CITY[to].name} office.\n\nPickup pass: ${link}\n\nSMTN International`,
  };
}

export function shipmentMessage(subject: string, message: string, orderId: number, appUrl: string): Email {
  const link = `${appUrl}/tracking/${orderId}`;
  return {
    subject,
    html: layout({
      preheader: message.slice(0, 90),
      heading: escape(subject),
      body: escape(message).replace(/\n/g, "<br>"),
      cta: { label: `Track order ${referenceCode(orderId)}`, href: link },
    }),
    text: `${message}\n\nTrack order ${referenceCode(orderId)}: ${link}\n\nSMTN International`,
  };
}

export function deliveryRequestNotice(
  orderId: number,
  request: { kind: string; address: string; phone: string; notes: string },
  appUrl: string,
): Email {
  const code = referenceCode(orderId);
  return {
    subject: `Delivery requested for order ${code}`,
    html: layout({
      preheader: `${request.kind} delivery requested.`,
      heading: `Delivery requested for ${code}`,
      body: detailRows([
        ["Type", request.kind],
        ["Address", request.address || "—"],
        ["Phone", request.phone || "—"],
        ["Notes", request.notes || "—"],
      ]),
      cta: { label: "Open order", href: `${appUrl}/dashboard/orders/${orderId}` },
    }),
    text: `Delivery requested for order ${code}\nType: ${request.kind}\nAddress: ${request.address}\nPhone: ${request.phone}\nNotes: ${request.notes}\n${appUrl}/dashboard/orders/${orderId}`,
  };
}

export function loginCode(code: string): Email {
  return {
    subject: `${code} is your SMTN sign-in code`,
    html: layout({
      preheader: "Expires in 10 minutes.",
      heading: "Your sign-in code",
      body: `<div style="font-size:40px;font-weight:900;letter-spacing:.18em;margin:8px 0 16px">${code}</div>It expires in 10 minutes. If you didn't try to sign in, ignore this email.`,
    }),
    text: `Your SMTN sign-in code is ${code}. It expires in 10 minutes.`,
  };
}
