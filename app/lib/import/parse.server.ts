import { Buffer } from "node:buffer";
import mammoth from "mammoth";
import { extractTextItems } from "unpdf";
import { FIELDS, guessMapping, type ImportField } from "./fields";

export interface ParsedTable {
  fileName: string;
  headers: string[];
  rows: string[][];
  mapping: Record<number, ImportField | "">;
  warnings: string[];
}

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 2000;

export class ImportError extends Error {}

/** Reads a Word (.docx), PDF or CSV manifest into a header row plus data rows. */
export async function parseManifest(file: File): Promise<ParsedTable> {
  if (file.size === 0) throw new ImportError("That file is empty.");
  if (file.size > MAX_BYTES) throw new ImportError("Files must be under 8 MB.");
  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  let table: string[][];
  if (name.endsWith(".docx")) table = await fromDocx(buffer);
  else if (name.endsWith(".pdf")) table = await fromPdf(buffer);
  else if (name.endsWith(".csv")) table = fromCsv(new TextDecoder().decode(buffer));
  else if (name.endsWith(".doc")) {
    throw new ImportError("Old .doc files can't be read. Open it in Word and save as .docx or PDF.");
  } else throw new ImportError("Upload a Word (.docx), PDF or CSV file.");

  const cleaned = table
    .map((row) => row.map((cell) => cell.replace(/\s+/g, " ").trim()))
    .filter((row) => row.some(Boolean));
  if (cleaned.length < 2) {
    throw new ImportError("No table found. The manifest needs a header row and at least one order.");
  }

  const headerIndex = findHeaderRow(cleaned);
  const headers = cleaned[headerIndex];
  const width = Math.max(...cleaned.map((r) => r.length));
  const pad = (row: string[]) => [...row, ...Array(width - row.length).fill("")];
  const rows = cleaned
    .slice(headerIndex + 1)
    .filter((row) => !isRepeatedHeader(row, headers))
    .slice(0, MAX_ROWS)
    .map(pad);

  const warnings: string[] = [];
  if (cleaned.length - headerIndex - 1 > MAX_ROWS) warnings.push(`Only the first ${MAX_ROWS} rows were read.`);

  return {
    fileName: file.name,
    headers: pad(headers),
    rows,
    mapping: guessMapping(pad(headers)),
    warnings,
  };
}

// -------------------------------------------------------------------- Word

async function fromDocx(buffer: ArrayBuffer): Promise<string[][]> {
  // mammoth's Node build reads `buffer`, its browser/worker build `arrayBuffer`.
  const input = { arrayBuffer: buffer, buffer: Buffer.from(buffer) } as unknown as { arrayBuffer: ArrayBuffer };
  const { value: html } = await mammoth.convertToHtml(input);
  const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => m[0]);
  if (tables.length === 0) {
    // No table: fall back to tab- or multi-space-separated lines.
    const { value: text } = await mammoth.extractRawText(input);
    return text.split(/\r?\n/).map((line) => line.split(/\t| {2,}/));
  }
  // Manifests often split one table across pages; join every table.
  return tables.flatMap((table) =>
    [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((tr) =>
      [...tr[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) => htmlText(cell[1])),
    ),
  );
}

function htmlText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

// --------------------------------------------------------------------- PDF

/**
 * PDFs have no tables, only positioned text. Group items into lines by their
 * y position, then into cells by the gaps between them, aligning cells to the
 * header row's column positions.
 */
async function fromPdf(buffer: ArrayBuffer): Promise<string[][]> {
  const { items } = await extractTextItems(new Uint8Array(buffer));
  const lines: { y: number; cells: { x: number; end: number; text: string }[] }[] = [];

  for (const page of items) {
    const pageLines: typeof lines = [];
    for (const item of page) {
      const text = item.str.trim();
      if (!text) continue;
      const line = pageLines.find((l) => Math.abs(l.y - item.y) < 3);
      const cell = { x: item.x, end: item.x + item.width, text };
      if (line) line.cells.push(cell);
      else pageLines.push({ y: item.y, cells: [cell] });
    }
    pageLines.sort((a, b) => b.y - a.y); // PDF y grows upward
    lines.push(...pageLines);
  }

  // Merge items that touch into one cell (a name split into words).
  const rows = lines.map((line) => {
    const sorted = line.cells.sort((a, b) => a.x - b.x);
    const merged: { x: number; end: number; text: string }[] = [];
    for (const cell of sorted) {
      const last = merged.at(-1);
      if (last && cell.x - last.end < 6) {
        last.text += ` ${cell.text}`;
        last.end = cell.end;
      } else merged.push({ ...cell });
    }
    return merged;
  });

  const headerRow = rows[findHeaderRow(rows.map((r) => r.map((c) => c.text)))] ?? rows[0];
  const columns = headerRow.map((c) => c.x);
  const table = rows.map((row) => {
    const cells: string[] = Array(columns.length).fill("");
    for (const cell of row) {
      let best = 0;
      for (let i = 0; i < columns.length; i++) {
        if (cell.x + 4 >= columns[i]) best = i;
      }
      cells[best] = cells[best] ? `${cells[best]} ${cell.text}` : cell.text;
    }
    return cells;
  });

  return normalizePositionedPdfRows(table);
}

/** PDFs often print one shipment across several baselines. Join continuation lines
 * under the same reference before presenting rows for mapping. */
function normalizePositionedPdfRows(table: string[][]) {
  const headerIndex = findHeaderRow(table);
  const headers = table[headerIndex] ?? [];
  const boxDetailsIndex = headers.findIndex((header) => /\bbox(?:es)?\b/i.test(header) && /\bweight\b/i.test(header) && /[×x]/i.test(header));
  if (boxDetailsIndex >= 0) headers[boxDetailsIndex] = "Box details";
  const headerMapping = guessMapping(headers);
  const headerCount = headerIndex + 1;
  const grouped = table.slice(0, headerCount).map((row) => [...row]);
  let current: string[] | null = null;

  for (const raw of table.slice(headerCount)) {
    const row = [...raw];
    if (!row.some((cell) => cell.trim())) continue;
    const key = row[0]?.trim() ?? "";
    if (
      isRepeatedHeader(row, headers) ||
      (key.toLowerCase() === (headers[0] ?? "").trim().toLowerCase() && Object.values(guessMapping(row)).filter(Boolean).length >= 2)
    ) continue;
    if (/^total\b/i.test(key)) continue;
    if (key) {
      current = row;
      grouped.push(current);
      continue;
    }

    if (!current) continue;
    for (let column = 1; column < row.length; column++) {
      const continuation = row[column]?.trim();
      if (continuation) current[column] = [current[column], continuation].filter(Boolean).join(" ");
    }
  }

  const senderIndex = Number(Object.keys(headerMapping).find((index) => headerMapping[Number(index)] === "senderName"));
  const receiverIndex = Number(Object.keys(headerMapping).find((index) => headerMapping[Number(index)] === "receiverName"));
  const senderNameIndex = Number.isInteger(senderIndex) ? senderIndex : -1;
  const receiverNameIndex = Number.isInteger(receiverIndex) ? receiverIndex : -1;
  const senderPhoneIndex = ensurePhoneColumn(grouped, headerCount, "senderPhone", "Sender phone");
  const receiverPhoneIndex = ensurePhoneColumn(grouped, headerCount, "receiverPhone", "Receiver phone");

  for (const row of grouped.slice(headerCount)) {
    splitPhoneFromName(row, senderNameIndex, senderPhoneIndex);
    splitPhoneFromName(row, receiverNameIndex, receiverPhoneIndex);
  }

  return grouped;
}

function ensurePhoneColumn(table: string[][], headerCount: number, field: "senderPhone" | "receiverPhone", label: string) {
  const headers = table[headerCount - 1] ?? [];
  const mapped = guessMapping(headers);
  const existing = Number(Object.keys(mapped).find((index) => mapped[Number(index)] === field));
  if (Number.isInteger(existing)) return existing;
  const index = Math.max(...table.map((row) => row.length), headers.length);
  headers[index] = label;
  for (const row of table) while (row.length <= index) row.push("");
  return index;
}

function splitPhoneFromName(row: string[], nameIndex: number, phoneIndex: number) {
  if (nameIndex < 0 || phoneIndex < 0) return;
  const source = row[nameIndex] ?? "";
  const candidates = source.match(/\+?\d[\d\s().-]{7,}\d/g) ?? [];
  const phones = candidates.filter((candidate) => {
    const digits = candidate.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  });
  if (!phones.length) return;
  let name = source;
  for (const phone of phones) name = name.replace(phone, " ");
  row[nameIndex] = name.replace(/\s+/g, " ").trim();
  row[phoneIndex] = [row[phoneIndex], ...phones].filter(Boolean).join(" / ");
}

// --------------------------------------------------------------------- CSV

function fromCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

// ---------------------------------------------------------------- helpers

/** The header is the first row that names at least two known fields. */
function findHeaderRow(rows: string[][]) {
  const index = rows.slice(0, 15).findIndex((row) => {
    const mapping = guessMapping(row);
    return Object.values(mapping).filter(Boolean).length >= 2;
  });
  return index === -1 ? 0 : index;
}

function isRepeatedHeader(row: string[], headers: string[]) {
  return row.join("|").toLowerCase() === headers.join("|").toLowerCase();
}

export { FIELDS };
