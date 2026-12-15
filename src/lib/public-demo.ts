import { classifyIntent, isNo, isYes, parseChoice } from "@/lib/agent-core";

export const DEMO_SLOTS = ["quinta às 14:00", "sexta às 15:30", "segunda às 09:00"] as const;
export type DemoStage = "idle" | "choose" | "confirm" | "reschedule" | "cancel" | "booked";
export type DemoMessage = { from: "patient" | "assistant"; text: string };
export type DemoState = { stage: DemoStage; selected: number | null; appointment: number | null; messages: DemoMessage[] };

export function newPublicDemo(): DemoState {
  return { stage: "idle", selected: null, appointment: null, messages: [] };
}

export function normalizeDemoPhone(value: string): string | null {
  if (!/^[+\d\s().-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `+55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return `+${digits}`;
  return null;
}

function slots(exclude: number | null) {
  return DEMO_SLOTS.map((slot, index) => index === exclude ? null : `${index + 1}. ${slot}`).filter(Boolean).join("\n");
}

export function replyToPublicDemo(state: DemoState, input: string): DemoState {
  const text = input.trim().slice(0, 500);
  if (!text) return state;
  const next = { ...state, messages: [...state.messages, { from: "patient" as const, text }] };
  const respond = (message: string, changes: Partial<DemoState> = {}): DemoState => ({
    ...next, ...changes, messages: [...next.messages, { from: "assistant", text: message }],
  });
  const intent = classifyIntent(text);
  if (intent === "urgencia" || intent === "humano") {
    return respond("Vou encaminhar seu pedido à equipe da clínica. Se houver dificuldade para respirar ou engolir, procure atendimento de urgência imediatamente.", { stage: state.appointment === null ? "idle" : "booked", selected: null });
  }
  if (intent === "cancelar" && state.stage !== "cancel") {
    return state.appointment === null
      ? respond("Você ainda não tem consulta nesta demonstração.")
      : respond(`Deseja cancelar a consulta de ${DEMO_SLOTS[state.appointment]}?`, { stage: "cancel", selected: null });
  }
  if (intent === "remarcar") {
    return state.appointment === null
      ? respond("Você ainda não tem consulta para remarcar. Quer agendar uma?")
      : respond(`Para qual horário deseja remarcar?\n${slots(state.appointment)}`, { stage: "reschedule", selected: null });
  }
  if (state.stage === "cancel") {
    if (isYes(text)) return respond("Consulta cancelada na agenda de demonstração.", { stage: "idle", appointment: null, selected: null });
    if (isNo(text)) return respond("Tudo bem, sua consulta continua marcada.", { stage: "booked" });
    return respond("Confirma o cancelamento? Responda sim ou não.");
  }
  if (state.stage === "confirm") {
    if (isYes(text) && state.selected !== null) return respond(`Consulta confirmada ${DEMO_SLOTS[state.selected]}. Lembrete incluído na fila fictícia.`, { stage: "booked", appointment: state.selected, selected: null });
    if (isNo(text)) return respond(`Vamos escolher outro horário:\n${slots(state.appointment)}`, { stage: state.appointment === null ? "choose" : "reschedule", selected: null });
    return respond("Posso confirmar esse horário? Responda sim ou não.");
  }
  if (state.stage === "choose" || state.stage === "reschedule") {
    const choice = parseChoice(text, DEMO_SLOTS.length);
    if (choice !== null && choice - 1 !== state.appointment) {
      const selected = choice - 1;
      return respond(`Confirma a consulta ${DEMO_SLOTS[selected]}?`, { stage: "confirm", selected });
    }
    return respond(`Escolha uma das opções disponíveis pelo número:\n${slots(state.appointment)}`);
  }
  if (intent === "agendar") {
    if (state.appointment !== null) return respond("Você já tem uma consulta nesta demonstração. Quer remarcar ou cancelar?", { stage: "booked" });
    return respond(`Tenho estes horários fictícios disponíveis:\n${slots(null)}`, { stage: "choose", selected: null });
  }
  return respond("Olá! Posso ajudar a agendar, remarcar ou cancelar uma consulta. O que você precisa?");
}
