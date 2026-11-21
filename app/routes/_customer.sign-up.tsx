import { redirect } from "react-router";
import type { Route } from "./+types/_customer.sign-up";

// One form handles both; keep /sign-up working for old links.
export function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  return redirect(`/sign-in${url.search}`);
}
