import { redirect } from "react-router";
import { signOut } from "~/lib/auth.server";
import type { Route } from "./+types/logout";

export function loader() {
  return redirect("/dashboard");
}

export function action({ request }: Route.ActionArgs) {
  return signOut(request);
}
