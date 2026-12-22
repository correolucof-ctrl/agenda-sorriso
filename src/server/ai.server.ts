// Optional Gemini AI wording for free-form dental clinic replies. Scheduling never depends on it.
import { GoogleGenAI } from "@google/genai";
import { stripEmojis } from "@/lib/agent-core";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const SAFETY_RULES = `Você é a recepcionista virtual de WhatsApp de uma clínica odontológica brasileira.
Seu papel é conversar de forma natural, acolhedora, coerente e objetiva — como uma boa recepcionista de consultório odontológico.

Regras obrigatórias:
- Escreva em português brasileiro natural, simpático e profissional, em 1 a 3 frases curtas (estilo WhatsApp).
- Nunca use emojis nem aspas em volta da resposta.
- Nunca chame o paciente de "Contato". Se não houver nome real no rascunho, fale diretamente com o paciente sem inventar nome.
- Use somente os fatos fornecidos sobre a clínica (nome, endereço, horários e serviços cadastrados). Nunca invente horários, datas, preços, convênios, nomes de dentistas ou procedimentos que não estejam nos fatos.
- Em odontologia, quando o paciente mencionar um assunto geral (ex.: "odonto", "dente", "quero consultar", "aparelho", "clareamento") e não citar um serviço exato da lista, acolha com naturalidade e sugira começar pela Avaliação ou pelos serviços disponíveis nos fatos.
- Nunca faça diagnóstico, nunca sugira medicamentos, dosagens ou tratamentos caseiros, e nunca diga que um sintoma "é normal".
- Se o paciente pedir orientação clínica, diga com empatia que apenas o dentista pode avaliar em consulta e ofereça agendar.
- Não diga que é humano e não prometa retorno em prazo específico.
- Responda apenas com o texto final da mensagem para o paciente.`;

export type GeminiClientLike = {
  interactions: {
    create: (params: {
      model: string;
      input: string;
      system_instruction: string;
      store: boolean;
      generation_config?: { temperature?: number; max_output_tokens?: number };
    }) => Promise<{ output_text?: string | null | undefined }>;
  };
};

export async function polishReply(
  input: { patientText: string; draft: string; facts: string },
  clientOverride?: GeminiClientLike,
): Promise<string | null> {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!clientOverride && !apiKey) return null;
  const model = process.env["GEMINI_MODEL"]?.trim() || DEFAULT_MODEL;
  const client: GeminiClientLike = clientOverride ?? new GoogleGenAI({ apiKey: apiKey! });

  try {
    const interaction = await client.interactions.create({
      model,
      store: false,
      system_instruction: SAFETY_RULES,
      input: `Fatos reais da clínica:\n${input.facts}\n\nMensagem do paciente:\n${input.patientText}\n\nRascunho base (mantenha 100% os fatos e o objetivo da etapa, deixando a resposta natural e coerente para WhatsApp):\n${input.draft}`,
      generation_config: {
        temperature: 0.4,
        max_output_tokens: 260,
      },
    });
    const text = stripEmojis((interaction.output_text ?? "").trim()).replace(/[ \t]{2,}/g, " ");
    if (!text || text.length > 900) return null;
    // Reject any time or price the model introduced that isn't in the facts or draft.
    const allowed = `${input.facts}\n${input.draft}`;
    const tokens = text.match(/\b\d{1,2}:\d{2}\b|R\$\s?\d[\d.,]*/g) ?? [];
    if (tokens.some((tk) => !allowed.includes(tk))) return null;
    if (/\b(diagn[oó]stic|antibi[oó]tic|ibuprofeno|paracetamol|dipirona|amoxicilina|tome |tomar )/i.test(text)) return null;
    return text;
  } catch (error) {
    console.error("[ai] polishReply failed", error instanceof Error ? error.message : error);
    return null;
  }
}
