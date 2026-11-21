import { requireStaff } from "~/lib/auth.server";
import { getDb } from "~/lib/data/index.server";
import type { Route } from "./+types/api.customer";

/** Staff-only lookup used by the order form: is this phone a known sender? */
export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  const phone = new URL(request.url).searchParams.get("phone") ?? "";
  if (!/^\+\d{8,15}$/.test(phone)) return { customer: null, orders: 0 };
  const db = await getDb(request);
  const customer = await db.findCustomerByPhone(phone);
  const orders = customer ? (await db.ordersForCustomer(customer.id)).length : 0;
  return { customer, orders };
}
