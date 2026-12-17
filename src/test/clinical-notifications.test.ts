import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dispatchClinicalNotifications } from "@/server/clinical-alerts.server";

describe("Fila de alertas clínicos", () => {
  it("não envia sem configuração", async () => {
    const rpc = vi.fn();
    const result = await dispatchClinicalNotifications({ rpc } as unknown as SupabaseClient, {});
    expect(result.configured).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([true, false])("registra o resultado do envio %s sem conteúdo do paciente", async (ok) => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: [{ id: "n", recipient_email: "a@example.com",
      conversation_id: "conversation", acknowledgment_token: "token", priority: "urgent" }], error: null })
      .mockResolvedValueOnce({ error: null });
    const send = vi.fn().mockResolvedValue({ ok, status: ok ? 201 : 401 });
    const result = await dispatchClinicalNotifications({ rpc } as unknown as SupabaseClient,
      { apiKey: "test", sender: "sender@example.com" }, 1, send as unknown as typeof fetch, "alert");
    expect(rpc).toHaveBeenNthCalledWith(1, "claim_clinical_notifications", { p_limit: 1, p_alert: "alert" });
    expect(rpc).toHaveBeenNthCalledWith(2, "finish_clinical_notification", { p_id: "n", p_sent: ok });
    expect(result.sent).toBe(ok ? 1 : 0);
    expect(result.failures).toEqual(ok ? {} : { brevo_http_401: 1 });
    const body = JSON.parse(send.mock.calls[0]![1].body);
    expect(body.textContent).toContain("#token");
    expect(body).not.toHaveProperty("patient");
  });
  it.each([302, 403, 429, 0])("classifica falha %i sem expor dados", async (status) => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: [{ id: "n", recipient_email: "private@example.com",
      conversation_id: "conversation", acknowledgment_token: "private" }] }).mockResolvedValueOnce({});
    const send = vi.fn().mockImplementation(async () => {
      if (!status) throw new Error("private");
      return new Response("private", { status });
    });
    const result = await dispatchClinicalNotifications({ rpc } as unknown as SupabaseClient,
      { apiKey: " private ", sender: "sender@example.com" }, 1, send);
    expect(send.mock.calls[0]![1].headers["api-key"]).toBe("private");
    expect(send.mock.calls[0]![1].redirect).toBe("manual");
    expect(result).toEqual({ configured: true, sent: 0, failed: 1,
      failures: { [status ? `brevo_http_${status}` : "brevo_network"]: 1 } });
    expect(rpc).toHaveBeenLastCalledWith("finish_clinical_notification", { p_id: "n", p_sent: false });
  });
});
