import { describe, expect, it } from "vitest";
import { classifyTriage, isGeneralGuidanceSafe, onCallConfigSchema, triageRecipient, TRIAGE_SAFETY_REPLY } from "@/lib/clinical-triage";

describe("Encaminhamento clínico", () => {
  it.each([
    ["Quero agendar uma limpeza", "normal"],
    ["Minha gengiva está inflamada", "moderate"],
    ["Estou com dor muito forte e febre", "urgent"],
    ["Meu dente caiu", "urgent"],
    ["Meu rosto está inchado e não consigo engolir", "emergency"],
    ["Estou com falta de ar", "emergency"],
    ["O sangramento não para", "emergency"],
    ["Quero falar com a recepção", "normal"],
  ] as const)("%s → %s", (text, level) => expect(classifyTriage(text)).toBe(level));
  it("prioriza emergência e encaminha ao contato correto", () => {
    expect(["normal", "moderate", "urgent", "emergency"].map((p) => triageRecipient(p as Parameters<typeof triageRecipient>[0])))
      .toEqual([null, "secondary", "primary", "primary"]);
    expect(TRIAGE_SAFETY_REPLY.emergency).toContain("192");
  });
  it("bloqueia orientação com dose ou prescrição", () => {
    expect(isGeneralGuidanceSafe("Procure avaliação odontológica.")).toBe(true);
    expect(isGeneralGuidanceSafe("Tome 500 mg de medicamento.")).toBe(false);
  });
  it("exige dois contatos distintos e aprovação profissional declarada", () => {
    const config = { primaryName: "Responsável A", primaryPhone: "+5562999990001", primaryEmail: "a@example.com",
      secondaryName: "Responsável B", secondaryPhone: "+5562999990002", secondaryEmail: "b@example.com",
      professionalName: "Dentista Teste", professionalRegistration: "CRO-GO", generalGuidance: "Procure avaliação odontológica.", approved: true };
    expect(onCallConfigSchema.safeParse(config).success).toBe(true);
    expect(onCallConfigSchema.safeParse({ ...config, secondaryEmail: config.primaryEmail }).success).toBe(false);
    expect(onCallConfigSchema.safeParse({ ...config, secondaryPhone: config.primaryPhone }).success).toBe(false);
    expect(onCallConfigSchema.safeParse({ ...config, approved: false }).success).toBe(false);
  });
});
