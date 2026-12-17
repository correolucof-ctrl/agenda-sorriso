import { createFileRoute } from "@tanstack/react-router";

function authorized(request: Request) {
  const secret = process.env["JOBS_CRON_SECRET"];
  const actual = request.headers.get("Authorization") ?? "";
  const expected = secret ? `Bearer ${secret}` : "";
  if (!secret || actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
export const Route = createFileRoute("/api/internal/clinical/run")({
  server: { handlers: { POST: async ({ request }) => {
    if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { dispatchClinicalNotifications } = await import("@/server/clinical-alerts.server");
    const result = await dispatchClinicalNotifications(supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient, {
      apiKey: process.env["BREVO_API_KEY"], sender: process.env["CLINICAL_ALERT_SENDER_EMAIL"],
    });
    return Response.json(result, {
      status: result.configured && result.failed === 0 ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  } } },
});
