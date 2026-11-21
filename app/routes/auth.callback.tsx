import { redirect } from "react-router";
import { SignInError, finishGoogleSignIn } from "~/lib/auth.server";
import type { Route } from "./+types/auth.callback";

export async function loader({ request }: Route.LoaderArgs) {
  try {
    return await finishGoogleSignIn(request);
  } catch (error) {
    if (error instanceof SignInError) {
      throw redirect(`/login?error=${encodeURIComponent(error.message)}`);
    }
    throw error;
  }
}
