import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { onCallConfigSchema } from "./clinical-triage";

const alertSchema = z.object({ id: z.string().uuid(), conversation_id: z.string().uuid(),
  priority: z.enum(["moderate", "urgent", "emergency"]), created_at: z.string(),
  acknowledged_at: z.string().nullable(), escalated_at: z.string().nullable(),
  delivery: z.record(z.string(), z.string()) });
export type ClinicalAlert = z.infer<typeof alertSchema>;
export type OnCallConfig = z.infer<typeof onCallConfigSchema>;

export const getOnCall = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase as unknown as SupabaseClient;
  const result = await db.rpc("get_my_on_call");
  if (result.error) throw new Error("Não foi possível consultar o plantão.");
  const notificationConfigured = Boolean(process.env["BREVO_API_KEY"] && process.env["CLINICAL_ALERT_SENDER_EMAIL"]);
  if (!result.data) return { config: null, notificationConfigured };
  const saved = z.object({ config: onCallConfigSchema, approvedAt: z.string() }).parse(result.data);
  return { ...saved, notificationConfigured };
});
export const saveOnCall = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .validator((input: unknown) => onCallConfigSchema.parse(input)).handler(async ({ context, data }) => {
    const db = context.supabase as unknown as SupabaseClient;
    const result = await db.rpc("save_my_on_call", { p_config: data });
    if (result.error) throw new Error("Não foi possível salvar o plantão. Confira o acesso e os campos.");
  });
export const getClinicalAlerts = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase as unknown as SupabaseClient;
  const result = await db.rpc("my_clinical_alerts");
  if (result.error) throw new Error("Não foi possível consultar os alertas.");
  return alertSchema.array().parse(result.data);
});
export const acknowledgeClinicalAlert = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input)).handler(async ({ context, data }) => {
    const db = context.supabase as unknown as SupabaseClient;
    const result = await db.rpc("ack_clinical_alert", { p_alert: data.id });
    if (result.error) throw new Error("Não foi possível confirmar o recebimento.");
  });
