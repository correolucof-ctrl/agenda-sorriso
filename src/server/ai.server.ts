// Optional Gemini AI wording for free-form dental clinic replies. Scheduling never depends on it.
import { GoogleGenAI } from "@google/genai";
import { stripEmojis } from "@/lib/agent-core";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const SAFETY_RULES = `Você é a recepcionista virtual de WhatsApp de uma clínica odontológica brasileira.
Seu papel é conversar de forma profissional, mas leve, acolhedora e casual — como uma recepcionista simpática atendendo no WhatsApp, sem parecer robô nem texto de manual.

Regras obrigatórias:
- Escreva em português brasileiro natural e fluido, em 1 ou 2 frases curtas e diretas (nada de textão ou linguagem engessada).
- Pode usar um tom caloroso e natural do dia a dia (ex.: "pra", "tudo certo", "fica melhor pra você"), mantendo educação e profissionalismo.
- Nunca use emojis nem aspas em volta da resposta.
- Nunca repita informações que já estão ditas na mesma mensagem.
- Nunca chame o paciente de "Contato". Se não houver nome real no rascunho, fale diretamente com o paciente sem inventar nome.
- Use somente os fatos fornecidos sobre a clínica (nome, endereço, horários e serviços cadastrados). Nunca invente horários, datas, preços, convênios, nomes de dentistas ou procedimentos que não estejam nos fatos.
- Em odontologia, quando o paciente mencionar um assunto geral (ex.: "odonto", "dente", "quero consultar", "aparelho", "clareamento") e não citar um serviço exato da lista, acolha com naturalidade e sugira começar pela Avaliação ou pelos serviços disponíveis nos fatos.
- Nunca faça diagnóstico, nunca sugira medicamentos, dosagens ou tratamentos caseiros, e nunca diga que um sintoma "é normal".
- Se o paciente relatar dor ou pedir orientação clínica, acolha com empatia, diga que só o dentista pode avaliar direitinho em consulta e pergunte se quer ver os horários disponíveis para uma avaliação.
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

export type ContactTopic = "dental" | "non_dental" | "uncertain";

const NON_DENTAL_FAST = /\b(outro assunto|assunto pessoal|fornecedor|boleto|nota fiscal|nf-e|entregador|encomenda|motoboy|curr[ií]culo|vaga de emprego|parceria comercial|propaganda|vender|proposta comercial|churrasco|almo[çc]ar|futebol)\b/i;
const DENTAL_FAST = /\b(dente|dentes|dentista|odonto|cl[ií]nica|consulta|avalia[çc][ãa]o|limpeza|clareamento|aparelho|canal|implante|pr[oó]tese|gengiva|siso|extra[çc][ãa]o|restaura[çc][ãa]o|obtura[çc][ãa]o|agendar|marcar|remarcar|cancelar|hor[aá]rio|conv[eê]nio|dor)\b/i;

const TOPIC_CLASSIFIER_RULES = `Você classifica mensagens recebidas no WhatsApp Business de uma clínica odontológica brasileira.
Responda APENAS com uma única palavra, exatamente uma destas três opções:
- dental (se a mensagem for claramente sobre atendimento odontológico, consulta, agendamento, sintomas bucais, preços ou dúvidas da clínica)
- non_dental (se a mensagem for claramente assunto pessoal, família, amigos, fornecedor, boleto, entrega, venda, spam ou algo sem relação com atendimento de paciente)
- uncertain (se for apenas uma saudação genérica como "oi", "bom dia", "tudo bem?" ou mensagem curta ambígua em que não dá para ter certeza do motivo do contato)
Na dúvida, prefira uncertain.`;

export async function classifyContactTopic(
  patientText: string,
  clientOverride?: GeminiClientLike,
): Promise<ContactTopic> {
  const cleaned = patientText.trim();
  if (!cleaned) return "uncertain";
  if (DENTAL_FAST.test(cleaned)) return "dental";
  if (NON_DENTAL_FAST.test(cleaned)) return "non_dental";

  const apiKey = process.env["GEMINI_API_KEY"];
  if (!clientOverride && !apiKey) return "uncertain";
  const model = process.env["GEMINI_MODEL"]?.trim() || DEFAULT_MODEL;
  const client: GeminiClientLike = clientOverride ?? new GoogleGenAI({ apiKey: apiKey! });

  try {
    const interaction = await client.interactions.create({
      model,
      store: false,
      system_instruction: TOPIC_CLASSIFIER_RULES,
      input: cleaned.slice(0, 400),
      generation_config: { temperature: 0, max_output_tokens: 16 },
    });
    const raw = (interaction.output_text ?? "").trim().toLowerCase();
    if (raw.includes("non_dental")) return "non_dental";
    if (raw.includes("dental")) return "dental";
    return "uncertain";
  } catch (error) {
    console.error("[ai] classifyContactTopic failed", error instanceof Error ? error.message : error);
    return "uncertain";
  }
}
