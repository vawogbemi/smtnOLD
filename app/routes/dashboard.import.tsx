import {
  Alert,
  Anchor,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { Dropzone } from "@mantine/dropzone";
import { IconFileTypePdf, IconFileTypeDocx, IconUpload } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { Link, useFetcher } from "react-router";
import { PageHeader } from "~/components/dash";
import { requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import { settings } from "~/lib/env.server";
import { referenceCode } from "~/lib/format";
import { cleanPhone, FIELDS, type ImportField } from "~/lib/import/fields";
import { ImportError, parseManifest, type ParsedTable } from "~/lib/import/parse.server";
import { rowToOrder } from "~/lib/import/rows";
import { sendEmail } from "~/lib/mail/send.server";
import { orderConfirmation } from "~/lib/mail/templates";
import { validateOrder } from "~/lib/orders.server";
import type { City, Method } from "~/lib/types";
import type { Route } from "./+types/dashboard.import";

export const meta: Route.MetaFunction = () => [{ title: "Import a manifest — SMTN Cargo" }];

export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  await requireStaff(request);

  if (request.headers.get("Content-Type")?.includes("application/json")) {
    const body = (await request.json()) as { orders: Record<string, unknown>[]; email: boolean };
    const db = await getDb(request);
    const created: { id: number; sender: string }[] = [];
    const failed: { row: number; reason: string }[] = [];
    for (const [i, raw] of (body.orders ?? []).slice(0, 2000).entries()) {
      const { input, errors } = validateOrder(raw);
      if (!input) {
        failed.push({ row: i + 1, reason: Object.values(errors)[0] ?? "Invalid row" });
        continue;
      }
      const order = await db.createOrder(input);
      created.push({ id: order.id, sender: input.sender.name });
      const to = [input.sender.email, input.receiver.email].filter(Boolean);
      if (body.email && to.length) {
        await sendEmail(request, db, to, orderConfirmation(order, input.from, input.to, settings().appUrl));
      }
    }
    return { created, failed };
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "Choose a file to import." };
  try {
    return { table: await parseManifest(file) };
  } catch (error) {
    if (error instanceof ImportError) return { error: error.message };
    console.error("manifest parse failed", error);
    return { error: "We couldn't read that file. Try saving it as PDF or .docx again." };
  }
}

const FIELD_OPTIONS = [
  { value: "", label: "Ignore" },
  ...Object.entries(FIELDS).map(([value, { label }]) => ({ value, label })),
];

export default function ImportManifest() {
  const parse = useFetcher<typeof action>();
  const commit = useFetcher<typeof action>();
  const parsed = parse.data && "table" in parse.data ? parse.data.table : null;
  const parseError = parse.data && "error" in parse.data ? parse.data.error : null;
  const result = commit.data && "created" in commit.data && commit.data.created ? { created: commit.data.created, failed: commit.data.failed ?? [] } : null;

  const upload = (files: File[]) => {
    const form = new FormData();
    form.set("file", files[0]);
    parse.submit(form, { method: "post", encType: "multipart/form-data" });
  };

  return (
    <>
      <PageHeader
        title="Import a manifest"
        description="Upload a Word (.docx), PDF or CSV manifest. Each row becomes an order on the open shipment for its route."
      />
      {result ? (
        <ImportResult result={result} onAgain={() => window.location.reload()} />
      ) : parsed ? (
        <Preview key={parsed.fileName + parsed.rows.length} table={parsed} commit={commit} />
      ) : (
        <Stack gap="md" maw={720}>
          <Dropzone
            onDrop={upload}
            loading={parse.state !== "idle"}
            maxFiles={1}
            maxSize={8 * 1024 * 1024}
            accept={{
              "application/pdf": [".pdf"],
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
              "text/csv": [".csv"],
            }}
            radius="lg"
          >
            <Group justify="center" gap="xl" mih={180} style={{ pointerEvents: "none" }}>
              <Dropzone.Accept>
                <IconUpload size={48} stroke={1.5} />
              </Dropzone.Accept>
              <Dropzone.Idle>
                <Group gap={6}>
                  <IconFileTypeDocx size={44} stroke={1.4} />
                  <IconFileTypePdf size={44} stroke={1.4} />
                </Group>
              </Dropzone.Idle>
              <div>
                <Text fz="lg" fw={700}>
                  Drop a manifest here, or click to choose
                </Text>
                <Text fz="sm" className="muted" mt={6}>
                  Needs a table with a header row: sender, phone, receiver, contents, boxes, weight. Up to 8 MB.
                </Text>
              </div>
            </Group>
          </Dropzone>
          {parseError && (
            <Alert color="red" title="That file didn't work">
              {parseError}
            </Alert>
          )}
        </Stack>
      )}
    </>
  );
}

function Preview({ table, commit }: { table: ParsedTable; commit: ReturnType<typeof useFetcher<typeof action>> }) {
  const [mapping, setMapping] = useState(table.mapping);
  const [route, setRoute] = useState("toronto-lagos");
  const [method, setMethod] = useState<Method>("air");
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const [email, setEmail] = useState(true);
  const [defaultSenderName, setDefaultSenderName] = useState("");
  const [defaultSenderPhone, setDefaultSenderPhone] = useState("");
  const [rowEdits, setRowEdits] = useState<Record<number, { senderName: string; senderPhone: string; receiverName: string; receiverPhone: string; boxes: string; weight: string }>>({});
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ senderName: string; senderPhone: string; receiverName: string; receiverPhone: string; boxes: string; weight: string } | null>(null);
  const [from, to] = route.split("-") as [City, City];

  const rows = useMemo(
    () =>
      table.rows.map((row, index) => {
        const edit = rowEdits[index];
        const inputRow = edit ? [...row] : row;
        const inputMapping = edit ? { ...mapping } : mapping;
        if (edit) {
          const values: [ImportField, string][] = [
            ["senderName", edit.senderName], ["senderPhone", edit.senderPhone],
            ["receiverName", edit.receiverName], ["receiverPhone", edit.receiverPhone],
            ["boxes", edit.boxes], ["weight", edit.weight],
          ];
          for (const [field, value] of values) {
            let column = Number(Object.keys(inputMapping).find((key) => inputMapping[Number(key)] === field));
            if (!Number.isInteger(column)) {
              column = inputRow.length;
              inputMapping[column] = field;
            }
            inputRow[column] = value;
          }
        }
        const order = rowToOrder(inputRow, inputMapping, { from, to, method: from === "toronto" ? method : "air" });
        if (!order.sender.name && defaultSenderName) order.sender.name = defaultSenderName.trim();
        if (!order.sender.phone && defaultSenderPhone) order.sender.phone = cleanPhone(defaultSenderPhone, from === "lagos" ? "+234" : "+1");
        const problems: string[] = [];
        if (!order.sender.name) problems.push("No sender name");
        if (!/^\+\d{8,15}$/.test(order.sender.phone)) problems.push("Sender phone missing or unreadable");
        if (!order.receiver.name) problems.push("No receiver name");
        if (!/^\+\d{8,15}$/.test(order.receiver.phone)) problems.push("Receiver phone missing or unreadable");
        if (order.method === "air" && order.boxes.every((b) => b.weight <= 0)) problems.push("No weight");
        return { order, problems };
      }),
    [table.rows, mapping, from, to, method, defaultSenderName, defaultSenderPhone, rowEdits],
  );
  const ready = rows.filter((r, i) => !skip.has(i) && r.problems.length === 0);
  const columnsMapped = new Set(Object.values(mapping).filter(Boolean));

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <div>
          <Text fw={800}>{table.fileName}</Text>
          <Text fz="sm" className="muted">
            {table.rows.length} rows found. Check the columns, then import.
          </Text>
        </div>
        <Group gap="sm">
          <SegmentedControl value={route} onChange={setRoute} data={[{ value: "toronto-lagos", label: "Toronto → Lagos" }, { value: "lagos-toronto", label: "Lagos → Toronto" }]} />
          <SegmentedControl
            value={from === "toronto" ? method : "air"}
            onChange={(v) => setMethod(v as Method)}
            data={[{ value: "air", label: "Air" }, { value: "ocean", label: "Barrels", disabled: from !== "toronto" }]}
          />
        </Group>
      </Group>

      {table.warnings.map((w) => (
        <Alert key={w} color="smtn">
          {w}
        </Alert>
      ))}
      {(!columnsMapped.has("senderName") || !columnsMapped.has("senderPhone")) && (
        <Alert color="smtn" title="Sender details are missing from this manifest">
          Enter one shared sender for these rows, or fix sender details individually on rows below. Orders are matched to customers by phone.
          <Group grow mt="sm">
            {!columnsMapped.has("senderName") && <TextInput label="Sender name for all rows" value={defaultSenderName} onChange={(e) => setDefaultSenderName(e.currentTarget.value)} />}
            {!columnsMapped.has("senderPhone") && <TextInput label="Sender phone for all rows" value={defaultSenderPhone} onChange={(e) => setDefaultSenderPhone(e.currentTarget.value)} />}
          </Group>
        </Alert>
      )}

      <div className="surface" style={{ overflow: "hidden" }}>
        <Table.ScrollContainer minWidth={Math.max(720, table.headers.length * 150)}>
          <Table stickyHeader verticalSpacing={6}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={44} />
                {table.headers.map((header, i) => (
                  <Table.Th key={i} miw={140}>
                    <Text fz="xs" className="muted" truncate mb={4} title={header}>
                      {header || `Column ${i + 1}`}
                    </Text>
                    <Select
                      size="xs"
                      data={FIELD_OPTIONS}
                      value={mapping[i] ?? ""}
                      aria-label={`Field for column ${header || i + 1}`}
                      onChange={(value) =>
                        setMapping((m) => {
                          const next = { ...m };
                          // A field can only come from one column.
                          for (const key of Object.keys(next)) if (value && next[Number(key)] === value) next[Number(key)] = "";
                          next[i] = (value ?? "") as ImportField | "";
                          return next;
                        })
                      }
                    />
                  </Table.Th>
                ))}
                <Table.Th miw={160}>Check</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {table.rows.map((row, i) => {
                const { problems } = rows[i];
                const skipped = skip.has(i);
                return (
                  <Table.Tr key={i} style={{ opacity: skipped ? 0.45 : 1 }}>
                    <Table.Td>
                      <Checkbox
                        aria-label={`Import row ${i + 1}`}
                        checked={!skipped}
                        onChange={(e) =>
                          setSkip((s) => {
                            const next = new Set(s);
                            if (e.currentTarget.checked) next.delete(i);
                            else next.add(i);
                            return next;
                          })
                        }
                      />
                    </Table.Td>
                    {row.map((cell, j) => (
                      <Table.Td key={j} fz="sm" c={mapping[j] ? undefined : "dimmed"}>
                        {cell}
                      </Table.Td>
                    ))}
                    <Table.Td>
                      {problems.length === 0 ? (
                        <Badge color="green">Ready</Badge>
                      ) : (
                        <Stack gap={4}>
                          <Tooltip label={problems.join(". ")} multiline w={240}>
                            <Badge color="red" variant="outline">{problems[0]}</Badge>
                          </Tooltip>
                          <Button
                            size="compact-xs"
                            variant="subtle"
                            onClick={() => {
                              const { order } = rows[i];
                              setEditingRow(i);
                              setDraft({
                                senderName: order.sender.name,
                                senderPhone: order.sender.phone,
                                receiverName: order.receiver.name,
                                receiverPhone: order.receiver.phone,
                                boxes: String(order.method === "ocean" ? order.large + order.small : order.boxes.length),
                                weight: String(order.boxes.reduce((sum, box) => sum + box.weight, 0)),
                              });
                            }}
                          >Fix row</Button>
                        </Stack>
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </div>

      <Group justify="space-between">
        <Checkbox label="Email each sender and receiver their reference number" checked={email} onChange={(e) => setEmail(e.currentTarget.checked)} />
        <Group gap="sm">
          <Button variant="default" onClick={() => window.location.reload()}>
            Choose another file
          </Button>
          <Button
            disabled={ready.length === 0}
            loading={commit.state !== "idle"}
            onClick={() =>
              commit.submit(
                { orders: ready.map((r) => r.order), email } as unknown as Record<string, string>,
                { method: "post", encType: "application/json" },
              )
            }
          >
            Import {ready.length} order{ready.length === 1 ? "" : "s"}
          </Button>
        </Group>
      </Group>

      {editingRow !== null && draft && (
        <Modal opened onClose={() => { setEditingRow(null); setDraft(null); }} title={`Complete row ${editingRow + 1}`} centered>
          <Stack>
            <TextInput label="Sender name" value={draft.senderName} onChange={(e) => setDraft({ ...draft, senderName: e.currentTarget.value })} required />
            <TextInput label="Sender phone" value={draft.senderPhone} onChange={(e) => setDraft({ ...draft, senderPhone: e.currentTarget.value })} required />
            <TextInput label="Receiver name" value={draft.receiverName} onChange={(e) => setDraft({ ...draft, receiverName: e.currentTarget.value })} required />
            <TextInput label="Receiver phone" value={draft.receiverPhone} onChange={(e) => setDraft({ ...draft, receiverPhone: e.currentTarget.value })} required />
            <TextInput label={method === "ocean" ? "Number of barrels" : "Number of boxes"} value={draft.boxes} onChange={(e) => setDraft({ ...draft, boxes: e.currentTarget.value })} required />
            {method === "air" && <TextInput label="Total weight (kg)" value={draft.weight} onChange={(e) => setDraft({ ...draft, weight: e.currentTarget.value })} required />}
            <Group justify="flex-end">
              <Button variant="default" onClick={() => { setEditingRow(null); setDraft(null); }}>Cancel</Button>
              <Button onClick={() => {
                setRowEdits((edits) => ({ ...edits, [editingRow]: draft }));
                setEditingRow(null);
                setDraft(null);
              }}>Save row</Button>
            </Group>
          </Stack>
        </Modal>
      )}
    </Stack>
  );
}

function ImportResult({
  result,
  onAgain,
}: {
  result: { created: { id: number; sender: string }[]; failed: { row: number; reason: string }[] };
  onAgain: () => void;
}) {
  return (
    <Stack gap="md" maw={720}>
      <Alert color={result.failed.length ? "smtn" : "green"} title={`Imported ${result.created.length} orders`}>
        {result.failed.length ? `${result.failed.length} rows were skipped.` : "Every row made it in."}
      </Alert>
      <div className="surface" style={{ padding: 16 }}>
        <Group gap={8}>
          {result.created.map((c) => (
            <Anchor key={c.id} component={Link} to={`/dashboard/orders/${c.id}`} className="num" fw={700}>
              {referenceCode(c.id)}
            </Anchor>
          ))}
        </Group>
        {result.failed.map((f) => (
          <Text key={f.row} fz="sm" c="red" mt={6}>
            Row {f.row}: {f.reason}
          </Text>
        ))}
      </div>
      <Group>
        <Button component={Link} to="/dashboard/shipments">
          View shipments
        </Button>
        <Button variant="default" onClick={onAgain}>
          Import another file
        </Button>
      </Group>
    </Stack>
  );
}
