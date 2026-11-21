import { redirect } from "react-router";
import type { Route } from "./+types/dashboard.references.$id";

// Old dashboard links used "references"; orders are the same thing.
export function loader({ params }: Route.LoaderArgs) {
  return redirect(`/dashboard/orders/${params.id}`, 301);
}
