import { createFileRoute } from "@tanstack/react-router";

declare const __SOMBAN_REVISION__: string;

// Public build metadata only; never returns account data, environment values or credentials.
export const Route = createFileRoute("/api/public/revision")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { revision: __SOMBAN_REVISION__ },
          { headers: { "Cache-Control": "no-store" } },
        ),
    },
  },
});
