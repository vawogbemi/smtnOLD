import { redirect } from "react-router";
import type { Route } from "./+types/o.$";

// Old SMS links were www.smtncargo.com/o/<ref> and /o/<ref>/pickup.
export function loader({ params }: Route.LoaderArgs) {
  const [ref, rest] = (params["*"] ?? "").split("/");
  const id = Number(ref);
  if (!Number.isInteger(id) || id <= 0) throw redirect("/tracking");
  return redirect(`/tracking/${id}${rest === "pickup" ? "/pickup" : ""}`, 301);
}
