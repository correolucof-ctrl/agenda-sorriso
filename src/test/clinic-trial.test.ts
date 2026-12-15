import { describe, expect, it } from "vitest";
import { myTrialSchema, trialActionSchema } from "@/lib/clinic-trial";

const clinic = "550e8400-e29b-41d4-a716-446655440000";
describe("Teste gratuito da clínica", () => {
  it("exige um plano válido para iniciar", () => {
    const input = { target_clinic: clinic, trial_action: "start", selected_plan: "essencial" };
    expect(trialActionSchema.safeParse(input).success).toBe(true);
    expect(trialActionSchema.safeParse({ ...input, selected_plan: null }).success).toBe(false);
    expect(trialActionSchema.safeParse({ ...input, selected_plan: "outro" }).success).toBe(false);
    expect(trialActionSchema.safeParse({ ...input, target_clinic: "inválido" }).success).toBe(false);
  });
  it.each(["extend", "suspend", "resume"])("aceita a ação administrativa %s sem alterar o plano", (action) => {
    expect(trialActionSchema.safeParse({ target_clinic: clinic, trial_action: action, selected_plan: null }).success).toBe(true);
  });
  it("descarta prazos enviados pelo cliente e rejeita ações desconhecidas", () => {
    const input = { target_clinic: clinic, trial_action: "start", selected_plan: "essencial", expires_at: "2099-01-01" };
    expect(trialActionSchema.parse(input)).not.toHaveProperty("expires_at");
    expect(trialActionSchema.safeParse({ ...input, trial_action: "charge" }).success).toBe(false);
  });
  it("aceita datas do banco com fuso e ausência de teste", () => {
    expect(myTrialSchema.safeParse(null).success).toBe(true);
    expect(myTrialSchema.safeParse({ started_at: "2026-12-15T12:00:00+00:00", expires_at: "2026-12-29T12:00:00+00:00", plan: "essencial", manageable: true }).success).toBe(true);
    expect(myTrialSchema.safeParse({ started_at: "inválido", expires_at: "inválido", plan: null, manageable: true }).success).toBe(false);
  });
});
