import { classifyIntent, CLINICAL_REPLY, detectFaqTopic, isNo, isYes, matchProfessional, matchService, parseChoice, parseDatePreference, parsePeriod, URGENCY_REPLY } from "./agent-core";
import { generateSlots, type BusyInterval, type HoursRow, type Slot } from "./scheduling";
import { businessDate, formatSlotLabel, localMinutes, zonedToUtc, parseClock, WEEKDAYS } from "./time";

export const DEMO_LIFETIME_MS = 60 * 60 * 1000;
export const DEMO_TIMEZONE = "America/Sao_Paulo";
export type DemoPerson = { id: string; name: string; specialty?: string };
export type DemoService = DemoPerson & { duration: number };
export type DemoBlock = { id: string; date: string; start: string; end: string; professionalId: string | null };
export type ClinicDemoConfig = {
  name: string; phone: string; address: string; hours: HoursRow[];
  professionals: DemoPerson[]; services: DemoService[]; blocks: DemoBlock[];
};
export type DemoAppointment = { id: string; patient: string; service: string; professional: string;
  professionalId: string; serviceId: string; start: string; end: string; status: "confirmed" | "cancelled" };
type Message = { from: "patient" | "assistant"; text: string };
type Stage = "idle" | "service" | "slot" | "ask_name" | "confirm" | "cancel";
export type DemoConversation = { id: string; patient: string; messages: Message[]; stage: Stage;
  serviceId: string | null; choices: Slot[]; selected: Slot | null; appointmentId: string | null };
export type ClinicDemo = { startedAt: number; config: ClinicDemoConfig; appointments: DemoAppointment[]; conversations: DemoConversation[] };

export const demoId = () => crypto.randomUUID();
export const demoExpired = (demo: ClinicDemo, now = Date.now()) => now >= demo.startedAt + DEMO_LIFETIME_MS;

const DEFAULT_DEMO_PATIENT_NAME = "Paciente de demonstração";

function extractDemoName(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^(?:ol[aá],?\s*|oi,?\s*)?(?:meu nome [eé]|me chamo|pode me chamar de|sou(?: [oa])?|[eé])\s+/i, "")
    .replace(/[.!?]+$/g, "")
    .trim()
    .slice(0, 80);
  if (cleaned.length < 2 || !/[a-zA-ZÀ-ÿ]{2}/.test(cleaned)) return null;
  if (isYes(cleaned) || isNo(cleaned) || /^\d+$/.test(cleaned)) return null;
  return cleaned;
}

export function newDemoConversation(patient: string): DemoConversation {
  return { id: demoId(), patient: patient.trim().slice(0, 80), messages: [], stage: "idle", serviceId: null,
    choices: [], selected: null, appointmentId: null };
}

export const DEFAULT_DEMO_CLINIC_NAME = "Clínica Sorriso";

export function newClinicDemo(now = Date.now(), clinicName?: string): ClinicDemo {
  const cleaned = clinicName?.trim().slice(0, 120) ?? "";
  const name = cleaned.length >= 3 ? cleaned : DEFAULT_DEMO_CLINIC_NAME;
  return { startedAt: now, config: {
    name, phone: "", address: "", blocks: [],
    hours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, is_open: weekday >= 1 && weekday <= 5,
      open_time: "08:00", close_time: "17:00", break_start: "12:00", break_end: "13:00" })),
    professionals: [{ id: demoId(), name: "Dra. de exemplo" }],
    services: [{ id: demoId(), name: "Avaliação", duration: 30 }, { id: demoId(), name: "Limpeza", duration: 45 }],
  }, appointments: [], conversations: [newDemoConversation("Paciente de demonstração")] };
}

function busyIntervals(demo: ClinicDemo, ignoreId?: string): BusyInterval[] {
  return [
    ...demo.appointments.filter((a) => a.status === "confirmed" && a.id !== ignoreId).map((a) => ({
      professionalId: a.professionalId, start: new Date(a.start), end: new Date(a.end), kind: "appointment" as const,
    })),
    ...demo.config.blocks.map((b) => ({ professionalId: b.professionalId,
      start: zonedToUtc(b.date, parseClock(b.start), DEMO_TIMEZONE), end: zonedToUtc(b.date, parseClock(b.end), DEMO_TIMEZONE), kind: "block" as const,
    })),
  ];
}

export function demoSlots(demo: ClinicDemo, serviceId: string, now = new Date(), professionalId?: string, ignoreId?: string): Slot[] {
  const service = demo.config.services.find((s) => s.id === serviceId);
  if (!service) return [];
  const ids = demo.config.professionals.filter((p) => !professionalId || p.id === professionalId).map((p) => p.id);
  return generateSlots({ timezone: DEMO_TIMEZONE, now, hours: demo.config.hours, minAdvanceMinutes: 0,
    maxAdvanceDays: 14, days: 15, stepMinutes: 30, durationMinutes: service.duration,
    professionalIds: ids, busy: busyIntervals(demo, ignoreId) });
}

export function validateDemoConfig(config: ClinicDemoConfig): string | null {
  const clock = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  const date = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (config.name.trim().length < 3) return "Informe o nome da clínica com pelo menos 3 caracteres.";
  if (config.phone && !/^\+?\d{10,15}$/.test(config.phone.replace(/[\s().-]/g, ""))) return "Informe um telefone válido com DDD.";
  if (!config.professionals.length || config.professionals.some((p) => !p.name.trim())) return "Informe ao menos um profissional com nome.";
  if (!config.services.length || config.services.some((s) => !s.name.trim() || !Number.isInteger(s.duration) || s.duration < 5 || s.duration > 240)) return "Informe serviços com duração entre 5 e 240 minutos.";
  if (!config.hours.some((h) => h.is_open)) return "Abra ao menos um dia da semana.";
  for (const h of config.hours.filter((row) => row.is_open)) {
    if (!clock(h.open_time) || !clock(h.close_time) || h.open_time >= h.close_time) return "Confira os horários de abertura e fechamento.";
    if ((h.break_start && !clock(h.break_start)) || (h.break_end && !clock(h.break_end))) return "Confira o horário do intervalo.";
    if (Boolean(h.break_start) !== Boolean(h.break_end) || (h.break_start && h.break_end && (h.break_start < h.open_time || h.break_end > h.close_time || h.break_start >= h.break_end))) return "O intervalo deve ficar dentro do horário de funcionamento.";
  }
  if (config.blocks.some((b) => !date(b.date) || !clock(b.start) || !clock(b.end) || b.start >= b.end || (b.professionalId && !config.professionals.some((p) => p.id === b.professionalId)))) return "Confira a data, o horário e o profissional dos bloqueios.";
  return null;
}

export function sendDemoMessage(demo: ClinicDemo, conversationId: string, input: string, now = new Date()): ClinicDemo {
  if (demoExpired(demo, now.getTime()) || !input.trim()) return demo;
  const original = demo.conversations.find((c) => c.id === conversationId);
  if (!original) return demo;
  const text = input.trim().slice(0, 500);
  let c: DemoConversation = { ...original, messages: [...original.messages, { from: "patient", text }] };
  let appointments = demo.appointments;
  const reply = (message: string, changes: Partial<DemoConversation> = {}) => {
    c = { ...c, ...changes, messages: [...c.messages, { from: "assistant", text: message }] };
  };
  const active = appointments.find((a) => a.id === c.appointmentId && a.status === "confirmed");
  const offer = (serviceId: string, rescheduling: boolean, query = "") => {
    const pro = matchProfessional(query, demo.config.professionals);
    const date = parseDatePreference(query, businessDate(now, DEMO_TIMEZONE));
    const period = parsePeriod(query);
    const slots = demoSlots(demo, serviceId, now, pro?.id, rescheduling ? active?.id : undefined)
      .filter((s) => (!date || s.date === date) && (!period || (period === "manha" ? localMinutes(new Date(s.start), DEMO_TIMEZONE) < 720 : localMinutes(new Date(s.start), DEMO_TIMEZONE) >= 720)))
      .filter((s) => !rescheduling || s.start !== active?.start || s.professionalId !== active?.professionalId).slice(0, 5);
    const options = slots.map((s, i) => `${i + 1}. ${formatSlotLabel(s.start, DEMO_TIMEZONE)} · ${demo.config.professionals.find((p) => p.id === s.professionalId)?.name ?? "Profissional"}`).join("\n");
    reply(slots.length ? `Horários disponíveis na agenda de demonstração:\n${options}` : "Não encontrei horários para essa preferência nos próximos 14 dias. Informe outro dia ou período.",
      { stage: "slot", serviceId, choices: slots, selected: null });
  };
  const intent = classifyIntent(text);
  const faq = intent === "duvida" ? detectFaqTopic(text) : null;
  const service = matchService(text, demo.config.services);
  if (intent === "urgencia") reply(URGENCY_REPLY, { stage: "idle", selected: null });
  else if (intent === "humano") reply("Seu pedido foi encaminhado à equipe nesta simulação.", { stage: "idle" });
  else if (faq === "clinica") reply(CLINICAL_REPLY, { stage: "idle" });
  else if (faq === "endereco") reply(demo.config.address ? `O endereço informado é ${demo.config.address}.` : "A clínica ainda não informou o endereço nesta demonstração.");
  else if (faq === "horario_funcionamento") reply(demo.config.hours.filter((h) => h.is_open).map((h) => `${WEEKDAYS[h.weekday]}: ${h.open_time} às ${h.close_time}${h.break_start && h.break_end ? `, intervalo ${h.break_start} às ${h.break_end}` : ""}`).join("\n"));
  else if (faq === "servicos") reply(`Serviços da clínica: ${demo.config.services.map((s) => `${s.name} (${s.duration} min)`).join(", ")}.`);
  else if (faq === "preco" || faq === "convenio" || faq === "pagamento") reply("Valores, convênios e formas de pagamento são informados diretamente pela equipe da clínica.");
  else if (intent === "cancelar") {
    if (active) reply("Confirma o cancelamento da consulta?", { stage: "cancel" });
    else reply("Não há consulta confirmada nesta conversa para cancelar.", { stage: "idle" });
  } else if (intent === "remarcar") {
    if (active && demo.config.services.some((s) => s.id === active.serviceId)) offer(active.serviceId, true, text);
    else reply("Não há consulta disponível para remarcar nesta conversa.", { stage: "idle" });
  } else if (c.stage === "cancel") {
    if (isYes(text) && intent !== "agendar" && active) {
      appointments = appointments.map((a) => a.id === active.id ? { ...a, status: "cancelled" } : a);
      reply("Consulta cancelada na agenda de demonstração.", { stage: "idle", appointmentId: null });
    } else if (isNo(text)) reply("Tudo bem, a consulta continua marcada.", { stage: "idle" });
    else reply("Confirma o cancelamento? Responda sim ou não.");
  } else if (c.stage === "confirm" && c.selected) {
    if (isYes(text) && intent !== "agendar") {
      const selected = c.selected;
      const available = demoSlots(demo, c.serviceId ?? "", now, selected.professionalId, active?.id)
        .some((s) => s.start === selected.start && s.end === selected.end);
      const chosenService = demo.config.services.find((s) => s.id === c.serviceId);
      const chosenPro = demo.config.professionals.find((p) => p.id === selected.professionalId);
      if (!available || !chosenService || !chosenPro) reply("Esse horário não está mais disponível. Solicite novos horários.", { stage: "idle", selected: null });
      else {
        const appointment: DemoAppointment = { id: active?.id ?? demoId(), patient: c.patient, service: chosenService.name,
          professional: chosenPro.name, professionalId: chosenPro.id, serviceId: chosenService.id,
          start: selected.start, end: selected.end, status: "confirmed" };
        appointments = [...appointments.filter((a) => a.id !== appointment.id), appointment];
        reply(`Consulta ${active ? "remarcada" : "confirmada"} ${formatSlotLabel(selected.start, DEMO_TIMEZONE)}. A agenda demonstrativa foi atualizada.`,
          { stage: "idle", appointmentId: appointment.id, selected: null, choices: [] });
      }
    } else if (isNo(text)) offer(c.serviceId ?? "", !!active);
    else reply("Confirma esse horário? Responda sim ou não.");
  } else if (c.stage === "ask_name" && c.selected) {
    const selected = c.selected;
    const parsedName = extractDemoName(text);
    if (!parsedName) {
      reply("Por favor, informe um nome fictício (pelo menos 2 letras) para registrarmos na agenda de demonstração.");
    } else {
      c = { ...c, patient: parsedName };
      reply(`Obrigado, ${parsedName}! Confirma ${formatSlotLabel(selected.start, DEMO_TIMEZONE)}?`, { stage: "confirm" });
    }
  } else if (c.stage === "slot") {
    const choice = parseChoice(text, c.choices.length);
    if (choice && c.choices[choice - 1]) {
      const selected = c.choices[choice - 1]!;
      if (c.patient === DEFAULT_DEMO_PATIENT_NAME) {
        reply("Ótimo! Para registrar na agenda de demonstração, qual é o seu nome completo? (Use um nome fictício)", { stage: "ask_name", selected });
      } else {
        reply(`Confirma ${formatSlotLabel(selected.start, DEMO_TIMEZONE)}?`, { stage: "confirm", selected });
      }
    } else offer(c.serviceId ?? "", !!active, text);
  } else if (c.stage === "service" && service) offer(service.id, false, text);
  else if (c.stage === "idle" && isYes(text) && original.messages[original.messages.length - 1]?.from === "assistant" &&
    /avalia[çc][ãa]o|hor[áa]rio|agendar|consulta/i.test(original.messages[original.messages.length - 1]!.text)) {
    const lastText = original.messages[original.messages.length - 1]!.text;
    const evalSvc = /avalia[çc][ãa]o/i.test(lastText) ? demo.config.services.find((s) => /avalia/i.test(s.name)) : undefined;
    if (active) reply("Você já tem uma consulta nesta conversa. Pode pedir para remarcar ou cancelar.", { stage: "idle" });
    else if (evalSvc) offer(evalSvc.id, false, text);
    else if (demo.config.services.length === 1) offer(demo.config.services[0]!.id, false, text);
    else reply(`Com certeza! Qual serviço você deseja agendar? ${demo.config.services.map((s) => s.name).join(", ")}.`, { stage: "service" });
  } else if (intent === "agendar" || service) {
    if (active) reply("Você já tem uma consulta nesta conversa. Pode pedir para remarcar ou cancelar.", { stage: "idle" });
    else if (service) offer(service.id, false, text);
    else reply(`Qual serviço deseja? ${demo.config.services.map((s) => s.name).join(", ")}.`, { stage: "service" });
  } else if (intent === "agradecimento") {
    reply("Por nada! Se precisar agendar, remarcar ou tirar alguma dúvida, estou por aqui.");
  } else if (intent === "saudacao" || original.messages.length === 0) {
    reply(`Olá! Bem-vindo à ${demo.config.name}. Posso ajudar a agendar, remarcar ou cancelar uma consulta. Serviços disponíveis: ${demo.config.services.map((s) => s.name).join(", ")}.`);
  } else {
    reply(`Posso ajudar com agendamentos, remarcações, cancelamentos ou dúvidas sobre a ${demo.config.name}. Os serviços disponíveis são: ${demo.config.services.map((s) => s.name).join(", ")}. Gostaria de ver os horários disponíveis?`);
  }
  return { ...demo, appointments, conversations: demo.conversations.map((item) => item.id === c.id ? c : item) };
}
