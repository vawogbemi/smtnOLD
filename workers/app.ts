import { createRequestHandler } from "react-router";
import { runWithEnv } from "../app/lib/context.server";
import { isLocalRequest } from "../app/lib/env.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  fetch(request, env, ctx) {
    return runWithEnv(env, ctx, () => {
      const url = new URL(request.url);
      const changesData = !["GET", "HEAD", "OPTIONS"].includes(request.method);
      const authAction = url.pathname === "/login" || url.pathname === "/logout";
      // The order form returns a typed action result so React Router can show
      // an in-app toast instead of treating a redirect as a failed submission.
      const orderForm = url.pathname === "/dashboard/new";

      // Local D1 is a test database. Reject all app writes here so a staff
      // member cannot mistake a local reference for a live shipment.
      if (isLocalRequest(request) && changesData && !authAction && !orderForm) {
        return Response.redirect(new URL("/local-only", request.url), 303);
      }

      return requestHandler(request);
    });
  },
} satisfies ExportedHandler<Env>;
