import { describe, expect, it, vi } from "vitest";
import { classifyContactTopic, polishReply, type GeminiClientLike } from "@/server/ai.server";

describe("Gemini AI receptionist polishReply", () => {
  it("retorna null silenciosamente quando GEMINI_API_KEY não está configurada", async () => {
    const previous = process.env["GEMINI_API_KEY"];
    delete process.env["GEMINI_API_KEY"];
    try {
      const result = await polishReply({ patientText: "Oi", draft: "Olá! Como posso ajudar?", facts: "Clínica Teste" });
      expect(result).toBeNull();
    } finally {
      if (previous !== undefined) process.env["GEMINI_API_KEY"] = previous;
    }
  });

  it("usa interactions.create com store: false, limpa emojis e mantém resposta segura", async () => {
    const create = vi.fn(async () => ({
      output_text: "Olá! 😊 Aqui na Clínica Sorriso podemos começar pela Avaliação (30 min). Quer ver os horários disponíveis?",
    }));
    const client: GeminiClientLike = { interactions: { create } };
    const result = await polishReply(
      {
        patientText: "Oi, quero ver um dente",
        draft: "Olá! Posso agendar sua Avaliação (30 min).",
        facts: "Clínica Sorriso\nServiços: Avaliação (30 min)",
      },
      client,
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-3.5-flash-lite",
        store: false,
      }),
    );
    expect(result).toBe("Olá! Aqui na Clínica Sorriso podemos começar pela Avaliação (30 min). Quer ver os horários disponíveis?");
  });

  it("rejeita resposta da IA que inventar preço, horário ou medicação", async () => {
    const facts = "Clínica Sorriso\nServiços: Avaliação (30 min)";
    const draft = "Os valores são informados na avaliação. Posso agendar?";

    const withFakePrice: GeminiClientLike = {
      interactions: { create: async () => ({ output_text: "A avaliação custa R$ 150,00. Quer agendar?" }) },
    };
    expect(await polishReply({ patientText: "Quanto custa?", draft, facts }, withFakePrice)).toBeNull();

    const withFakeTime: GeminiClientLike = {
      interactions: { create: async () => ({ output_text: "Temos vaga hoje às 15:30! Quer marcar?" }) },
    };
    expect(await polishReply({ patientText: "Tem hoje?", draft, facts }, withFakeTime)).toBeNull();

    const withMedication: GeminiClientLike = {
      interactions: { create: async () => ({ output_text: "Enquanto não vem, tome dipirona para aliviar a dor." }) },
    };
    expect(await polishReply({ patientText: "Estou com dor", draft, facts }, withMedication)).toBeNull();
  });

  it("classifica corretamente assunto odontológico, não odontológico e incerto", async () => {
    expect(await classifyContactTopic("Oi, quero marcar uma limpeza")).toBe("dental");
    expect(await classifyContactTopic("Segue o boleto do fornecedor")).toBe("non_dental");
    const nonDentalClient: GeminiClientLike = {
      interactions: { create: async () => ({ output_text: "non_dental" }) },
    };
    expect(await classifyContactTopic("E aí, chega que horas no futebol?", nonDentalClient)).toBe("non_dental");
    const uncertainClient: GeminiClientLike = {
      interactions: { create: async () => ({ output_text: "uncertain" }) },
    };
    expect(await classifyContactTopic("Bom dia, tudo bem?", uncertainClient)).toBe("uncertain");
  });
});
