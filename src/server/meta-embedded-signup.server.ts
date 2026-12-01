import type { SupabaseClient } from "@supabase/supabase-js";
import { registerClinicNumber } from "./whatsapp-clinic.server";

const digits = /^\d{5,30}$/;

type GraphFetch = typeof fetch;
type TokenResponse = { access_token?: string };
type PhoneResponse = { data?: Array<{ id?: string; display_phone_number?: string }> };
type PhoneDetails = { id?: string; display_phone_number?: string; is_on_biz_app?: boolean; platform_type?: string };

function graphVersion(): string {
  const version = process.env["META_GRAPH_API_VERSION"] ?? "v27.0";
  if (!/^v\d+\.\d+$/.test(version)) throw new Error("Versão da API Meta inválida.");
  return version;
}

/** The exchangeable code expires quickly. Never return or log it or the business token. */
export async function exchangeCoexistenceCode(input: {
  code: string; wabaId: string; phoneId: string; appId: string; appSecret: string;
}, request: GraphFetch = fetch): Promise<{ token: string; displayPhone: string }> {
  if (!digits.test(input.wabaId) || !digits.test(input.phoneId) || !digits.test(input.appId) ||
      !input.code || !input.appSecret) throw new Error("Dados da conexão Meta inválidos.");
  const base = `https://graph.facebook.com/${graphVersion()}`;
  const query = new URLSearchParams({ client_id: input.appId, client_secret: input.appSecret, code: input.code });
  const exchanged = await request(`${base}/oauth/access_token?${query}`, { cache: "no-store" });
  if (!exchanged.ok) throw new Error("A Meta não aceitou a autorização. Tente conectar novamente.");
  const token = ((await exchanged.json()) as TokenResponse).access_token;
  if (!token) throw new Error("A Meta não retornou acesso para a clínica.");

  const numbers = await request(`${base}/${input.wabaId}/phone_numbers?fields=id,display_phone_number`, {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
  });
  if (!numbers.ok) throw new Error("Não foi possível conferir o número autorizado na Meta.");
  const rows = ((await numbers.json()) as PhoneResponse).data;
  const phone = rows?.find((item) => item.id === input.phoneId);
  if (!phone?.display_phone_number) throw new Error("O número não pertence à conta autorizada na Meta.");
  const detailsResponse = await request(`${base}/${input.phoneId}?fields=id,display_phone_number,is_on_biz_app,platform_type`, {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
  });
  if (!detailsResponse.ok) throw new Error("Não foi possível conferir a coexistência na Meta.");
  const details = (await detailsResponse.json()) as PhoneDetails;
  if (details.id !== input.phoneId || details.display_phone_number !== phone.display_phone_number ||
      details.is_on_biz_app !== true || details.platform_type !== "CLOUD_API") {
    throw new Error("A Meta não confirmou a coexistência deste número com o WhatsApp Business.");
  }
  return { token, displayPhone: phone.display_phone_number };
}

export async function completeCoexistenceSignup(db: SupabaseClient, input: {
  clinicId: string; code: string; wabaId: string; phoneId: string;
}, request: GraphFetch = fetch): Promise<{ displayPhone: string }> {
  const appId = process.env["META_APP_ID"];
  const appSecret = process.env["META_APP_SECRET"];
  if (!appId || !appSecret || !process.env["META_TOKEN_ENCRYPTION_KEY"]) {
    throw new Error("Cadastro integrado da Meta ainda não configurado no servidor.");
  }

  const { data: access, error: accessError } = await db.from("commercial_access")
    .select("status,expires_at").eq("clinic_id", input.clinicId).maybeSingle();
  if (accessError || access?.status !== "approved" || !access.expires_at ||
      new Date(access.expires_at).getTime() <= Date.now()) {
    throw new Error("A clínica precisa estar aprovada e com acesso vigente.");
  }
  const { data: existing, error: existingError } = await db.from("whatsapp_clinic_numbers")
    .select("phone_number_id").eq("clinic_id", input.clinicId).maybeSingle();
  if (existingError) throw new Error("Não foi possível conferir o número atual da clínica.");
  if (existing && existing.phone_number_id !== input.phoneId) {
    throw new Error("Esta clínica já possui outro número. Revise o vínculo antes de substituí-lo.");
  }

  const verified = await exchangeCoexistenceCode({ ...input, appId, appSecret }, request);
  const base = `https://graph.facebook.com/${graphVersion()}`;
  const subscription = await request(`${base}/${input.wabaId}/subscribed_apps`, {
    method: "POST", headers: { Authorization: `Bearer ${verified.token}` },
  });
  if (!subscription.ok || ((await subscription.json()) as { success?: boolean }).success !== true) {
    throw new Error("A Meta não confirmou a assinatura dos eventos desta conta.");
  }

  await registerClinicNumber(db, { clinicId: input.clinicId, phoneId: input.phoneId,
    displayPhone: verified.displayPhone, accessToken: verified.token });
  return { displayPhone: verified.displayPhone };
}
