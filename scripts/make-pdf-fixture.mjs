// Writes test/fixtures/manifest.pdf: a table-style manifest like staff print.
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { readFileSync, writeFileSync } from "node:fs";

const rows = readFileSync("test/fixtures/manifest.csv", "utf8").trim().split("\n").map((l) => l.split(","));
const doc = new jsPDF({ orientation: "landscape" });
doc.text("SMTN Manifest - Shipment 52", 14, 14);
autoTable(doc, { startY: 20, head: [rows[0]], body: rows.slice(1), theme: "plain" });
writeFileSync("test/fixtures/manifest.pdf", Buffer.from(doc.output("arraybuffer")));
