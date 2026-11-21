import { createRequestHandler } from "react-router";
import { runWithEnv } from "../app/lib/context.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  fetch(request, env, ctx) {
    return runWithEnv(env, ctx, () => requestHandler(request));
  },
} satisfies ExportedHandler<Env>;
