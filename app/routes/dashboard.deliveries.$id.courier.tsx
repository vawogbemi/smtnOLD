import { data } from "react-router";
import { requireStaff } from "~/lib/auth.server";
import { OFFICE_ADDRESS, parcelProblems, parseAddress } from "~/lib/courier/address";
import { couriersFor, providerById } from "~/lib/courier/index.server";
import { CourierError, type CourierAddress, type Parcel, type Quote, type QuoteInput } from "~/lib/courier/types";
import { getDb, requireId } from "~/lib/data/index.server";
import type { Route } from "./+types/dashboard.deliveries.$id.courier";

// Resource route for the "Book courier" drawer on /dashboard/deliveries:
// the loader fills the drawer, the action gets quotes and buys a label.

async function load(request: Request, params: { id: string }) {
  await requireStaff(request);
  const db = await getDb(request);
  const found = await db.deliveryJob(requireId(params.id));
  if (!found) throw new Response("Not found", { status: 404 });
  return found;
}

const parcelsFrom = (boxes: { length: number; width: number; height: number; weight: number }[]): Parcel[] =>
  boxes.map((b) => ({ length: b.length, width: b.width, height: b.height, weight: b.weight }));

export async function loader({ request, params }: Route.LoaderArgs) {
  const { job, boxes } = await load(request, params);
  const { providers, notes } = couriersFor(job.to, request);
  return {
    address: {
      name: job.receiverName,
      phone: job.phone || job.receiverPhone,
      email: job.receiverEmail,
      ...parseAddress(job.address, job.to),
    } satisfies CourierAddress,
    parcels: parcelsFrom(boxes),
    parcelProblem: parcelProblems(parcelsFrom(boxes)),
    providers: providers.map((p) => ({ id: p.id, name: p.name, test: p.test })),
    notes,
  };
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function action({ request, params }: Route.ActionArgs) {
  const { job, boxes } = await load(request, params);
  const form = await request.formData();
  const intent = field(form, "intent");

  if (job.booking) return data({ error: "This delivery is already booked." }, { status: 409 });

  const to: CourierAddress = {
    name: field(form, "name"),
    phone: field(form, "phone"),
    email: field(form, "email"),
    street1: field(form, "street1"),
    street2: field(form, "street2"),
    city: field(form, "city"),
    state: field(form, "state"),
    zip: field(form, "zip").toUpperCase(),
    country: job.to === "lagos" ? "NG" : "CA",
  };
  const missing = [
    !to.name && "name",
    !to.phone && "phone",
    !to.street1 && "street",
    !to.city && "city",
    !to.state && (job.to === "lagos" ? "state" : "province"),
    job.to === "toronto" && !to.zip && "postal code",
  ].filter(Boolean);
  if (missing.length) return data({ error: `Fill in the receiver's ${missing.join(", ")}.` }, { status: 400 });

  const parcels = parcelsFrom(boxes);
  const problem = parcelProblems(parcels);
  if (problem) return data({ error: problem }, { status: 400 });

  const input: QuoteInput = {
    from: OFFICE_ADDRESS[job.to],
    to,
    parcels,
    contents: "Personal effects",
  };

  if (intent === "quote") {
    const { providers } = couriersFor(job.to, request);
    if (providers.length === 0) return data({ error: "No courier account is set up for this city yet." }, { status: 400 });
    const results = await Promise.allSettled(providers.map((p) => p.quote(input)));
    const quotes: Quote[] = [];
    const problems: string[] = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled") quotes.push(...r.value);
      else problems.push(`${providers[i].name}: ${message(r.reason)}`);
    });
    quotes.sort((a, b) => a.amount - b.amount);
    if (quotes.length === 0 && problems.length === 0) problems.push("No courier offered a rate for this address.");
    return { quotes, problems };
  }

  if (intent === "buy") {
    const provider = providerById(job.to, request, field(form, "provider"));
    const rateId = field(form, "rateId");
    if (!provider || !rateId) return data({ error: "Pick a quote first." }, { status: 400 });
    try {
      const booking = await provider.buy(rateId, input);
      const db = await getDb(request);
      await db.saveCourierBooking(job.id, booking);
      return { booking };
    } catch (error) {
      return data({ error: `${provider.name}: ${message(error)}` }, { status: 502 });
    }
  }

  throw new Response("Bad request", { status: 400 });
}

function message(error: unknown) {
  if (error instanceof CourierError) return error.message;
  console.error("Courier API error", error);
  return "Something went wrong talking to the courier. Try again in a minute.";
}
