import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { encryptToken } from "@/server/google-calendar.server";
import { resolveClinicNumber } from "@/server/whatsapp-clinic.server";
import { handleMetaWebhook } from "@/server/meta-webhook.server";
import type { StoredEvent, WaStore } from "@/server/whatsapp-webhook.server";

const key = btoa(String.fromCharCode(...new Uint8Array(32).fill(23)));
const clinicA = "clinic-a";
const clinicB = "clinic-b";

function db(numbers: Record<string, Record<string, unknown>>, access: Record<string, Record<string, unknown>>): SupabaseClient {
  return { from(table: string) {
    let field = "";
    let value = "";
    const query = {
      select: () => query,
      eq: (name: string, target: string) => { field = name; value = target; return query; },
      maybeSingle: async () => ({ data: table === "whatsapp_clinic_numbers"
        ? (field === "phone_number_id" ? numbers[value] ?? null : null)
        : (field === "clinic_id" ? access[value] ?? null : null), error: null }),
    };
    return query;
  } } as unknown as SupabaseClient;
}

async function signed(phoneId: string, messageId: string): Promise<Request> {
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "messages", value: {
    messaging_product: "whatsapp", metadata: { phone_number_id: phoneId },
    messages: [{ id: messageId, from: "5511900000000", type: "text", text: { body: "Consulta" } }],
  } }] }] });
  const secret = new TextEncoder().encode("test-app-secret");
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  const hex = Array.from(signature, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return new Request("https://example.test/api/public/whatsapp/webhook", { method: "POST", body,
    headers: { "x-hub-signature-256": `sha256=${hex}` } });
}

describe("isolamento de números oficiais das clínicas", () => {
  it("roteia cada número à sua clínica e descarta número suspenso ou desconhecido", async () => {
    const previousKey = process.env["META_TOKEN_ENCRYPTION_KEY"];
    process.env["META_TOKEN_ENCRYPTION_KEY"] = key;
    try {
      const future = new Date(Date.now() + 86_400_000).toISOString();
      const numbers = {
        "111111": { clinic_id: clinicA, phone_number_id: "111111", access_token_ciphertext: await encryptToken("token-a", key), status: "active", sending_paused: true },
        "222222": { clinic_id: clinicB, phone_number_id: "222222", access_token_ciphertext: await encryptToken("token-b", key), status: "active", sending_paused: true },
      };
      const access = {
        [clinicA]: { status: "approved", expires_at: future, payment_required: false },
        [clinicB]: { status: "approved", expires_at: future, payment_required: false },
      };
      const database = db(numbers, access);
      expect(await resolveClinicNumber(database, "111111")).toMatchObject({ clinicId: clinicA, phoneId: "111111", token: "token-a" });
      expect(await resolveClinicNumber(database, "222222")).toMatchObject({ clinicId: clinicB, phoneId: "222222", token: "token-b" });

      const received: string[] = [];
      const store: WaStore = {
        loadAllowlist: vi.fn(async () => []),
        saveEvent: vi.fn(async (event) => ({ id: event.deliveryId, ...event, processedAt: null, attempts: 0 } as StoredEvent)),
        markProcessed: vi.fn(async () => {}), markPending: vi.fn(async () => {}), listDue: vi.fn(async () => []),
      };
      const deps = { appSecret: "test-app-secret", store,
        isConnectedNumber: async (phoneId: string) => !!(await resolveClinicNumber(database, phoneId)),
        process: async (row: StoredEvent) => {
          const payload = row.payload as { entry: Array<{ changes: Array<{ value: { metadata: { phone_number_id: string } } }> }> };
          received.push(payload.entry[0]!.changes[0]!.value.metadata.phone_number_id);
        },
      };
      expect((await handleMetaWebhook(await signed("111111", "wamid.a"), deps)).status).toBe(200);
      expect((await handleMetaWebhook(await signed("222222", "wamid.b"), deps)).status).toBe(200);
      expect(received).toEqual(["111111", "222222"]);

      access[clinicB]!.status = "suspended";
      expect(await resolveClinicNumber(database, "222222")).toBeNull();
      expect((await handleMetaWebhook(await signed("222222", "wamid.c"), deps)).status).toBe(200);
      expect((await handleMetaWebhook(await signed("333333", "wamid.d"), deps)).status).toBe(200);
      expect(received).toEqual(["111111", "222222"]);
      expect(store.loadAllowlist).not.toHaveBeenCalled();
    } finally {
      if (previousKey === undefined) delete process.env["META_TOKEN_ENCRYPTION_KEY"];
      else process.env["META_TOKEN_ENCRYPTION_KEY"] = previousKey;
    }
  });
});
