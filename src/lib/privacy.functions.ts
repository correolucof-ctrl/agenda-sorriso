import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CommercialTerms = { version: string; body: string; accepted: boolean };
export type PrivacyKind = "access" | "correction" | "deletion";
export type PrivacyStatus = "pending" | "reviewing" | "completed" | "rejected";
export type PrivacyRequest = { id: string; kind: PrivacyKind; status: PrivacyStatus; created_at: string };
export type AdminPrivacyRequest = PrivacyRequest & { clinic_name: string };
export const PRIVACY_LABELS: Record<PrivacyKind, string> = { access: "Acesso aos dados", correction: "Correção", deletion: "Exclusão" };
export const PRIVACY_STATUS: Record<PrivacyStatus, string> = { pending: "Pendente", reviewing: "Em análise", completed: "Concluída", rejected: "Recusada" };

export async function requireAcceptedTerms(db: SupabaseClient) {
  const { data, error } = await db.rpc("my_commercial_terms");
  if (error || !data?.accepted) throw new Error("Leia e aceite os termos comerciais vigentes antes de contratar.");
}

export const getPrivacyOverview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase as unknown as SupabaseClient;
  const [terms, requests] = await Promise.all([db.rpc("my_commercial_terms"), db.rpc("my_privacy_requests")]);
  if (terms.error || requests.error) throw new Error("Não foi possível carregar os controles de privacidade.");
  return { terms: terms.data as CommercialTerms | null, requests: (requests.data ?? []) as PrivacyRequest[] };
});

export const acceptCurrentTerms = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ version: z.string().min(1).max(80), accepted: z.literal(true) }).parse(input))
  .handler(async ({ context, data }) => {
    const { error } = await (context.supabase as unknown as SupabaseClient).rpc("accept_commercial_terms", { expected_version: data.version });
    if (error) throw new Error("Não foi possível registrar o aceite. Confira a versão atual dos termos.");
    return { ok: true };
  });

export const requestPrivacy = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ kind: z.enum(["access", "correction", "deletion"]) }).parse(input))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await (context.supabase as unknown as SupabaseClient).rpc("request_clinic_privacy", { kind_requested: data.kind });
    if (error || !id) throw new Error("Não foi possível registrar a solicitação.");
    return { id: String(id) };
  });

export const listPrivacyRequests = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await (context.supabase as unknown as SupabaseClient).rpc("admin_privacy_requests");
  if (error) throw new Error("Não foi possível consultar as solicitações.");
  return (data ?? []) as AdminPrivacyRequest[];
});

export const reviewPrivacyRequest = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["reviewing", "completed", "rejected"]), note: z.string().trim().max(500) }).parse(input))
  .handler(async ({ context, data }) => {
    if (data.status !== "reviewing" && data.note.length < 8) throw new Error("Informe uma justificativa com pelo menos 8 caracteres.");
    const { error } = await (context.supabase as unknown as SupabaseClient).rpc("review_privacy_request", {
      request_id: data.id, next_status: data.status, resolution_note: data.note,
    });
    if (error) throw new Error("Não foi possível atualizar a solicitação.");
    return { ok: true };
  });
