import type { SupabaseClient } from "@supabase/supabase-js";
import type { TriageLevel } from "@/lib/clinical-triage";
import { isGeneralGuidanceSafe } from "@/lib/clinical-triage";

type Notification = { id: string; recipient_email: string; conversation_id: string; priority: string; acknowledgment_token: string };

// Only operational metadata is sent to the email provider. No patient text is included.
export async function dispatchClinicalNotifications(db: SupabaseClient, env: {
  apiKey?: string | undefined; sender?: string | undefined;
}, limit = 10, send: typeof fetch = fetch, alertId?: string) {
  const apiKey = env.apiKey?.trim();
  const sender = env.sender?.trim();
  if (!apiKey || !sender) return { configured: false, sent: 0, failed: 0 };
  const claimed = await db.rpc("claim_clinical_notifications", { p_limit: limit, p_alert: alertId ?? null });
  if (claimed.error) throw new Error("Falha ao consultar a fila de alertas.");
  let sent = 0;
  let failed = 0;
  const failures: Record<string, number> = {};
  function countFailure(reason: string) {
    failures[reason] = (failures[reason] ?? 0) + 1;
  }
  await Promise.all((claimed.data as Notification[]).map(async (item) => {
    let delivered = false;
    try {
      const response = await send("https://api.brevo.com/v3/smtp/email", {
        method: "POST", signal: AbortSignal.timeout(1500),
        redirect: "manual",
        headers: { "api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify({
          sender: { name: "Agenda Sorriso", email: sender },
          to: [{ email: item.recipient_email }],
          subject: "Agenda Sorriso — atendimento pendente",
          textContent: "Há um atendimento pendente na sua clínica. Entre no painel para consultar: https://agenda.winp.com.br/conversas?id=" + encodeURIComponent(item.conversation_id) +
            "\nPara confirmar o recebimento deste alerta: https://agenda.winp.com.br/confirmar-alerta#" + encodeURIComponent(item.acknowledgment_token),
        }),
      });
      delivered = response.ok;
      if (!delivered) countFailure(`brevo_http_${response.status}`);
    } catch {
      countFailure("brevo_network");
    }
    const result = await db.rpc("finish_clinical_notification", { p_id: item.id, p_sent: delivered });
    if (result.error) countFailure("queue_finish");
    if (delivered && !result.error) sent++; else failed++;
  }));
  return { configured: true, sent, failed, failures };
}

export async function recordClinicalAlert(conversationId: string, messageId: string, level: Exclude<TriageLevel, "normal">, channel: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  const result = await db.rpc("record_clinical_alert", { p_conversation: conversationId, p_message: messageId, p_priority: level });
  if (result.error) throw new Error("Não foi possível registrar o alerta clínico.");
  if (channel === "whatsapp") {
    // A failed delivery remains queued for the scheduled worker.
    await dispatchClinicalNotifications(db, {
      apiKey: process.env["BREVO_API_KEY"], sender: process.env["CLINICAL_ALERT_SENDER_EMAIL"],
    }, 1, fetch, String(result.data)).catch(() => console.error("[clinical-alerts] Falha no despacho imediato."));
  }
}

export async function approvedGuidance(clinicId: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("clinics").select("id").eq("id", clinicId).maybeSingle();
  if (error || !data) return null;
  const db = supabaseAdmin as unknown as SupabaseClient;
  const result = await db.from("clinic_on_call").select("config").eq("clinic_id", clinicId).maybeSingle();
  const guidance = result.data?.config?.generalGuidance;
  return typeof guidance === "string" && isGeneralGuidanceSafe(guidance) ? guidance : null;
}
