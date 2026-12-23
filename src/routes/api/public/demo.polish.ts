import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/demo/polish")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleDemoPolish } = await import("@/server/demo-polish.server");
        return handleDemoPolish(request);
      },
    },
  },
});
