import { describe, expect, it } from "vitest";
import { manualAccessSchema, manualMethodLabel, manualPaymentRecordSchema } from "@/lib/manual-billing";

const clinic = "550e8400-e29b-41d4-a716-446655440000";

describe("Pagamento manual da clínica", () => {
  it("aceita dados válidos de liberação por Pix", () => {
    const input = {
      target_clinic: clinic,
      selected_plan: "essencial",
      paid_until: "2027-01-28T23:59:59-03:00",
      payment_method: "pix",
      amount_cents: 6900,
      payment_reference: "PIX-12345",
    };
    const parsed = manualAccessSchema.safeParse(input);
    expect(parsed.success).toBe(true);
  });

  it("rejeita plano, forma de pagamento, valor ou referência inválidos", () => {
    const base = {
      target_clinic: clinic,
      selected_plan: "essencial",
      paid_until: "2027-01-28T23:59:59-03:00",
      payment_method: "pix",
    };
    expect(manualAccessSchema.safeParse({ ...base, selected_plan: "gratis" }).success).toBe(false);
    expect(manualAccessSchema.safeParse({ ...base, payment_method: "cartao" }).success).toBe(false);
    expect(manualAccessSchema.safeParse({ ...base, paid_until: "2027-01-28" }).success).toBe(false);
    expect(manualAccessSchema.safeParse({ ...base, amount_cents: -1 }).success).toBe(false);
    expect(manualAccessSchema.safeParse({ ...base, payment_reference: "x".repeat(121) }).success).toBe(false);
  });

  it("valida o retorno do último pagamento manual e formata o rótulo", () => {
    expect(
      manualPaymentRecordSchema.safeParse({
        clinic_id: clinic,
        plan: "profissional",
        paid_until: "2027-02-28T02:59:59+00:00",
        method: "pix",
        amount_cents: null,
        created_at: "2026-12-28T15:00:00+00:00",
      }).success,
    ).toBe(true);
    expect(manualMethodLabel("pix")).toBe("Pix");
    expect(manualMethodLabel("transferencia")).toBe("Transferência");
  });
});
