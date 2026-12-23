import { classifyIntent, CLINICAL_REPLY, detectFaqTopic, isNo, isYes, matchProfessional, matchService, parseChoice, parseDatePreference, parsePeriod, URGENCY_REPLY } from "./agent-core";
import { generateSlots, type BusyInterval, type HoursRow, type Slot } from "./scheduling";
import { businessDate, formatSlotLabel, localMinutes, zonedToUtc, parseClock, WEEKDAYS } from "./time";

export const DEMO_LIFETIME_MS = 60 * 60 * 1000;
export const DEMO_TIMEZONE = "America/Sao_Paulo";
export type DemoPerson = { id: string; name: string; specialty?: string };
export type DemoService = DemoPerson & { duration: number };
export type DemoBlock = { id: string; date: string; start: string; end: string; professionalId: string | null };
export type ClinicDemoConfig = {
  name: string;
  logoDataUrl?: string | null;
  phone: string;
  address: string;
  hours: HoursRow[];
  professionals: DemoPerson[];
  services: DemoService[];
  blocks: DemoBlock[];
};
export type DemoAppointment = {
  id: string;
  patient: string;
  service: string;
  professional: string;
  professionalId: string;
  serviceId: string;
  start: string;
  end: string;
  status: "confirmed" | "cancelled";
};
export type DemoMessage = { from: "patient" | "assistant" | "clinic" | "system"; text: string };
type Stage = "idle" | "service" | "slot" | "ask_name" | "confirm" | "cancel";
export type DemoConversationMode = "bot" | "human";
export type DemoConversation = {
  id: string;
  patient: string;
  subtitle?: string;
  mode: DemoConversationMode;
  messages: DemoMessage[];
  stage: Stage;
  serviceId: string | null;
  choices: Slot[];
  selected: Slot | null;
  appointmentId: string | null;
};
export type ClinicDemo = {
  startedAt: number;
  config: ClinicDemoConfig;
  appointments: DemoAppointment[];
  conversations: DemoConversation[];
};

export const demoId = () => crypto.randomUUID();
export const demoExpired = (demo: ClinicDemo, now = Date.now()) => now >= demo.startedAt + DEMO_LIFETIME_MS;

export const DEFAULT_DEMO_CLINIC_NAME = "Clínica Sorriso";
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

export function newDemoConversation(patient: string, subtitle?: string): DemoConversation {
  return {
    id: demoId(),
    patient: patient.trim().slice(0, 80),
    ...(subtitle ? { subtitle } : {}),
    mode: "bot",
    messages: [],
    stage: "idle",
    serviceId: null,
    choices: [],
    selected: null,
    appointmentId: null,
  };
}

export function newClinicDemo(now = Date.now(), clinicName?: string, logoDataUrl?: string | null): ClinicDemo {
  const cleaned = clinicName?.trim().slice(0, 120) ?? "";
  const name = cleaned.length >= 3 ? cleaned : DEFAULT_DEMO_CLINIC_NAME;
  const proMarina: DemoPerson = { id: demoId(), name: "Dra. Marina Costa", specialty: "Clínica Geral" };
  const proRafael: DemoPerson = { id: demoId(), name: "Dr. Rafael Mendes", specialty: "Ortodontia e Clareamento" };
  const svcAvaliacao: DemoService = { id: demoId(), name: "Avaliação", duration: 30 };
  const svcLimpeza: DemoService = { id: demoId(), name: "Limpeza", duration: 45 };
  const svcClareamento: DemoService = { id: demoId(), name: "Clareamento", duration: 60 };
  const svcAparelho: DemoService = { id: demoId(), name: "Retorno de aparelho", duration: 30 };

  const base: ClinicDemo = {
    startedAt: now,
    config: {
      name,
      logoDataUrl: logoDataUrl ?? null,
      phone: "(11) 90000-0000",
      address: "Av. Paulista, 1000 · Sala 402 (endereço fictício)",
      blocks: [],
      hours: Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        is_open: weekday >= 1 && weekday <= 5,
        open_time: "08:00",
        close_time: "17:00",
        break_start: "12:00",
        break_end: "13:00",
      })),
      professionals: [proMarina, proRafael],
      services: [svcAvaliacao, svcLimpeza, svcClareamento, svcAparelho],
    },
    appointments: [],
    conversations: [],
  };

  const nowDate = new Date(now);
  const evalSlots = demoSlots(base, svcAvaliacao.id, nowDate, proMarina.id);
  const anaSlot = evalSlots[0];
  const appointments: DemoAppointment[] = [];
  let anaApptId: string | null = null;
  if (anaSlot) {
    anaApptId = demoId();
    appointments.push({
      id: anaApptId,
      patient: "Ana Paula Ribeiro",
      service: svcAvaliacao.name,
      professional: proMarina.name,
      professionalId: proMarina.id,
      serviceId: svcAvaliacao.id,
      start: anaSlot.start,
      end: anaSlot.end,
      status: "confirmed",
    });
  }

  const seededWithAppt: ClinicDemo = { ...base, appointments };
  const brunoChoices = demoSlots(seededWithAppt, svcLimpeza.id, nowDate).slice(0, 4);
  const brunoOptions = brunoChoices
    .map((s, i) => `${i + 1}. ${formatSlotLabel(s.start, DEMO_TIMEZONE)} · ${base.config.professionals.find((p) => p.id === s.professionalId)?.name ?? "Profissional"}`)
    .join("\n");

  const freshConv: DemoConversation = newDemoConversation(DEFAULT_DEMO_PATIENT_NAME, "Conversa nova (comece do zero)");

  const brunoConv: DemoConversation = {
    id: demoId(),
    patient: "Bruno Ferreira",
    subtitle: "Em andamento (escolha um horário)",
    mode: "bot",
    stage: brunoChoices.length ? "slot" : "idle",
    serviceId: svcLimpeza.id,
    choices: brunoChoices,
    selected: null,
    appointmentId: null,
    messages: [
      { from: "patient", text: "Oi! Quero agendar uma limpeza essa semana." },
      {
        from: "assistant",
        text: brunoChoices.length
          ? `Claro, Bruno! Para limpeza, tenho esses horários livres na ${name}:\n${brunoOptions}\n\nQual número fica melhor pra você?`
          : `Olá, Bruno! Bem-vindo à ${name}. Qual dia fica melhor para a sua limpeza?`,
      },
    ],
  };

  const anaConv: DemoConversation = {
    id: demoId(),
    patient: "Ana Paula Ribeiro",
    subtitle: "Consulta já confirmada (teste remarcar/cancelar)",
    mode: "bot",
    stage: "idle",
    serviceId: svcAvaliacao.id,
    choices: [],
    selected: null,
    appointmentId: anaApptId,
    messages: [
      { from: "patient", text: "Oi, gostaria de marcar uma avaliação." },
      {
        from: "assistant",
        text: anaSlot
          ? `Perfeito, Ana Paula! Sua avaliação está confirmada para ${formatSlotLabel(anaSlot.start, DEMO_TIMEZONE)} com ${proMarina.name}. Se precisar remarcar ou cancelar, é só avisar por aqui.`
          : `Olá, Ana Paula! Como posso ajudar com sua avaliação na ${name}?`,
      },
    ],
  };

  const carlaConv: DemoConversation = {
    id: demoId(),
    patient: "Carla Mendes",
    subtitle: "Com a equipe (urgência / pausa da IA)",
    mode: "human",
    stage: "idle",
    serviceId: null,
    choices: [],
    selected: null,
    appointmentId: null,
    messages: [
      { from: "patient", text: "Estou com dor muito forte no siso e o rosto inchado." },
      { from: "assistant", text: URGENCY_REPLY },
      { from: "system", text: "Urgência detectada: assistente automático pausado e conversa encaminhada para a equipe." },
    ],
  };

  return {
    ...seededWithAppt,
    conversations: [freshConv, brunoConv, anaConv, carlaConv],
  };
}

function busyIntervals(demo: ClinicDemo, ignoreId?: string): BusyInterval[] {
  return [
    ...demo.appointments
      .filter((a) => a.status === "confirmed" && a.id !== ignoreId)
      .map((a) => ({
        professionalId: a.professionalId,
        start: new Date(a.start),
        end: new Date(a.end),
        kind: "appointment" as const,
      })),
    ...demo.config.blocks.map((b) => ({
      professionalId: b.professionalId,
      start: zonedToUtc(b.date, parseClock(b.start), DEMO_TIMEZONE),
      end: zonedToUtc(b.date, parseClock(b.end), DEMO_TIMEZONE),
      kind: "block" as const,
    })),
  ];
}

export function demoSlots(demo: ClinicDemo, serviceId: string, now = new Date(), professionalId?: string, ignoreId?: string): Slot[] {
  const service = demo.config.services.find((s) => s.id === serviceId);
  if (!service) return [];
  const ids = demo.config.professionals.filter((p) => !professionalId || p.id === professionalId).map((p) => p.id);
  return generateSlots({
    timezone: DEMO_TIMEZONE,
    now,
    hours: demo.config.hours,
    minAdvanceMinutes: 0,
    maxAdvanceDays: 14,
    days: 15,
    stepMinutes: 30,
    durationMinutes: service.duration,
    professionalIds: ids,
    busy: busyIntervals(demo, ignoreId),
  });
}

export function validateDemoConfig(config: ClinicDemoConfig): string | null {
  const clock = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  const date = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (config.name.trim().length < 3) return "Informe o nome da clínica com pelo menos 3 caracteres.";
  if (config.phone && !/^\+?\d{10,15}$/.test(config.phone.replace(/[\s().-]/g, ""))) return "Informe um telefone válido com DDD.";
  if (!config.professionals.length || config.professionals.some((p) => !p.name.trim())) return "Informe ao menos um profissional com nome.";
  if (!config.services.length || config.services.some((s) => !s.name.trim() || !Number.isInteger(s.duration) || s.duration < 5 || s.duration > 240))
    return "Informe serviços com duração entre 5 e 240 minutos.";
  if (!config.hours.some((h) => h.is_open)) return "Abra ao menos um dia da semana.";
  for (const h of config.hours.filter((row) => row.is_open)) {
    if (!clock(h.open_time) || !clock(h.close_time) || h.open_time >= h.close_time) return "Confira os horários de abertura e fechamento.";
    if ((h.break_start && !clock(h.break_start)) || (h.break_end && !clock(h.break_end))) return "Confira o horário do intervalo.";
    if (Boolean(h.break_start) !== Boolean(h.break_end) || (h.break_start && h.break_end && (h.break_start < h.open_time || h.break_end > h.close_time || h.break_start >= h.break_end)))
      return "O intervalo deve ficar dentro do horário de funcionamento.";
  }
  if (
    config.blocks.some(
      (b) =>
        !date(b.date) ||
        !clock(b.start) ||
        !clock(b.end) ||
        b.start >= b.end ||
        (b.professionalId && !config.professionals.some((p) => p.id === b.professionalId)),
    )
  )
    return "Confira a data, o horário e o profissional dos bloqueios.";
  return null;
}

export function setDemoConversationMode(demo: ClinicDemo, conversationId: string, mode: DemoConversationMode): ClinicDemo {
  const original = demo.conversations.find((c) => c.id === conversationId);
  if (!original || original.mode === mode) return demo;
  const note =
    mode === "human"
      ? "Equipe assumiu o atendimento. Assistente automático pausado."
      : "Conversa devolvida ao assistente automático.";
  const next: DemoConversation = {
    ...original,
    mode,
    stage: mode === "bot" ? "idle" : original.stage,
    messages: [...original.messages, { from: "system", text: note }],
  };
  return { ...demo, conversations: demo.conversations.map((item) => (item.id === next.id ? next : item)) };
}

export function sendDemoClinicReply(demo: ClinicDemo, conversationId: string, input: string, now = new Date()): ClinicDemo {
  if (demoExpired(demo, now.getTime()) || !input.trim()) return demo;
  const original = demo.conversations.find((c) => c.id === conversationId);
  if (!original) return demo;
  const text = input.trim().slice(0, 500);
  const extra: DemoMessage[] =
    original.mode !== "human"
      ? [
          { from: "clinic", text },
          { from: "system", text: "A equipe respondeu pelo WhatsApp da clínica. Assistente automático pausado automaticamente." },
        ]
      : [{ from: "clinic", text }];
  const next: DemoConversation = {
    ...original,
    mode: "human",
    messages: [...original.messages, ...extra],
  };
  return { ...demo, conversations: demo.conversations.map((item) => (item.id === next.id ? next : item)) };
}

export function sendDemoMessage(demo: ClinicDemo, conversationId: string, input: string, now = new Date()): ClinicDemo {
  if (demoExpired(demo, now.getTime()) || !input.trim()) return demo;
  const original = demo.conversations.find((c) => c.id === conversationId);
  if (!original) return demo;
  const text = input.trim().slice(0, 500);

  if (original.mode === "human") {
    const next: DemoConversation = {
      ...original,
      messages: [
        ...original.messages,
        { from: "patient", text },
        { from: "system", text: "Mensagem recebida. A IA está pausada porque esta conversa está com a equipe da clínica." },
      ],
    };
    return { ...demo, conversations: demo.conversations.map((item) => (item.id === next.id ? next : item)) };
  }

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
      .filter((s) => !rescheduling || s.start !== active?.start || s.professionalId !== active?.professionalId)
      .slice(0, 5);
    const options = slots
      .map((s, i) => `${i + 1}. ${formatSlotLabel(s.start, DEMO_TIMEZONE)} · ${demo.config.professionals.find((p) => p.id === s.professionalId)?.name ?? "Profissional"}`)
      .join("\n");
    reply(
      slots.length
        ? `Tenho esses horários livres:\n${options}\n\nQual número fica melhor pra você?`
        : "Não encontrei horários para essa preferência nos próximos 14 dias. Informe outro dia ou período.",
      { stage: "slot", serviceId, choices: slots, selected: null },
    );
  };
  const intent = classifyIntent(text);
  const faq = intent === "duvida" ? detectFaqTopic(text) : null;
  const service = matchService(text, demo.config.services);
  if (intent === "urgencia") {
    c = {
      ...c,
      mode: "human",
      stage: "idle",
      selected: null,
      messages: [
        ...c.messages,
        { from: "assistant", text: URGENCY_REPLY },
        { from: "system", text: "Urgência detectada: assistente pausado e alerta enviado para a equipe." },
      ],
    };
  } else if (faq === "clinica" || /\b(dor|doendo|inchad|sens[ií]vel|sangrando|quebrou|inflamad)\b/i.test(text)) {
    reply(CLINICAL_REPLY, { stage: "idle" });
  } else if (faq === "endereco") {
    reply(demo.config.address ? `Nosso endereço é ${demo.config.address}.` : "O endereço fica disponível no cadastro da clínica.");
  } else if (faq === "horario_funcionamento") {
    const open = demo.config.hours
      .filter((h) => h.is_open)
      .map((h) => `${WEEKDAYS[h.weekday]}: ${h.open_time} às ${h.close_time}`)
      .join(", ");
    reply(`Funcionamos em: ${open || "horários definidos na configuração"}.`);
  } else if (faq === "servicos") {
    reply(`Oferecemos: ${demo.config.services.map((s) => `${s.name} (${s.duration} min)`).join(", ")}.`);
  } else if (faq === "preco" || faq === "convenio" || faq === "pagamento") {
    reply(
      `Os valores e condições de pagamento são informados pela equipe da ${demo.config.name} após a avaliação. Posso agendar um horário pra você?`,
    );
  } else if (intent === "humano") {
    c = {
      ...c,
      mode: "human",
      stage: "idle",
      selected: null,
      messages: [
        ...c.messages,
        { from: "assistant", text: "Claro! Vou chamar alguém da nossa equipe pra continuar seu atendimento por aqui." },
        { from: "system", text: "Paciente pediu atendente: assistente pausado e conversa com a equipe." },
      ],
    };
  } else if (intent === "cancelar") {
    if (active) reply(`Confirma o cancelamento de ${formatSlotLabel(active.start, DEMO_TIMEZONE)}?`, { stage: "cancel" });
    else reply("Não encontrei nenhuma consulta confirmada nesta conversa para cancelar.", { stage: "idle" });
  } else if (intent === "remarcar") {
    if (active && demo.config.services.some((s) => s.id === active.serviceId)) offer(active.serviceId, true, text);
    else reply("Não encontrei consulta ativa nesta conversa para remarcar. Quer agendar uma nova?", { stage: "idle" });
  } else if (c.stage === "cancel") {
    if (isYes(text) && intent !== "agendar" && active) {
      appointments = appointments.map((a) => (a.id === active.id ? { ...a, status: "cancelled" } : a));
      reply("Tudo certo, sua consulta foi cancelada. A agenda já foi atualizada!", { stage: "idle", appointmentId: null });
    } else if (isNo(text)) reply("Tudo bem, sua consulta continua marcada!", { stage: "idle" });
    else reply("Posso confirmar o cancelamento? Responda sim ou não.");
  } else if (c.stage === "confirm" && c.selected) {
    if (isYes(text) && intent !== "agendar") {
      const selected = c.selected;
      const available = demoSlots(demo, c.serviceId ?? "", now, selected.professionalId, active?.id).some(
        (s) => s.start === selected.start && s.end === selected.end,
      );
      const chosenService = demo.config.services.find((s) => s.id === c.serviceId);
      const chosenPro = demo.config.professionals.find((p) => p.id === selected.professionalId);
      if (!available || !chosenService || !chosenPro) {
        reply("Esse horário não está mais disponível. Quer ver outros horários?", { stage: "idle", selected: null });
      } else {
        const appointment: DemoAppointment = {
          id: active?.id ?? demoId(),
          patient: c.patient,
          service: chosenService.name,
          professional: chosenPro.name,
          professionalId: chosenPro.id,
          serviceId: chosenService.id,
          start: selected.start,
          end: selected.end,
          status: "confirmed",
        };
        appointments = [...appointments.filter((a) => a.id !== appointment.id), appointment];
        reply(
          `Pronto, ${c.patient}! Sua consulta de ${chosenService.name.toLowerCase()} está ${active ? "remarcada" : "confirmada"} para ${formatSlotLabel(selected.start, DEMO_TIMEZONE)} com ${chosenPro.name}.`,
          { stage: "idle", appointmentId: appointment.id, selected: null, choices: [] },
        );
      }
    } else if (isNo(text)) offer(c.serviceId ?? "", !!active);
    else reply("Posso confirmar esse horário? Responda sim ou não.");
  } else if (c.stage === "ask_name" && c.selected) {
    const selected = c.selected;
    const parsedName = extractDemoName(text);
    if (!parsedName) {
      reply("Por favor, informe um nome fictício (pelo menos 2 letras) pra registrarmos na agenda.");
    } else {
      c = { ...c, patient: parsedName, subtitle: "Agendamento em andamento" };
      reply(`Obrigado, ${parsedName}! Posso confirmar ${formatSlotLabel(selected.start, DEMO_TIMEZONE)}?`, { stage: "confirm" });
    }
  } else if (c.stage === "slot") {
    const choice = parseChoice(text, c.choices.length);
    if (choice && c.choices[choice - 1]) {
      const selected = c.choices[choice - 1]!;
      if (c.patient === DEFAULT_DEMO_PATIENT_NAME) {
        reply("Perfeito! Pra deixar tudo certinho na agenda, qual é o seu nome completo? (Use um nome fictício)", { stage: "ask_name", selected });
      } else {
        reply(`Posso confirmar ${formatSlotLabel(selected.start, DEMO_TIMEZONE)}?`, { stage: "confirm", selected });
      }
    } else offer(c.serviceId ?? "", !!active, text);
  } else if (c.stage === "service" && service) {
    offer(service.id, false, text);
  } else if (
    c.stage === "idle" &&
    isYes(text) &&
    original.messages[original.messages.length - 1]?.from === "assistant" &&
    /avalia[çc][ãa]o|hor[áa]rio|agendar|consulta/i.test(original.messages[original.messages.length - 1]!.text)
  ) {
    const lastText = original.messages[original.messages.length - 1]!.text;
    const evalSvc = /avalia[çc][ãa]o/i.test(lastText) ? demo.config.services.find((s) => /avalia/i.test(s.name)) : undefined;
    if (active) reply("Você já tem uma consulta confirmada nesta conversa. Pode pedir pra remarcar ou cancelar!", { stage: "idle" });
    else if (evalSvc) offer(evalSvc.id, false, text);
    else if (demo.config.services.length === 1) offer(demo.config.services[0]!.id, false, text);
    else reply(`Com certeza! Qual serviço você deseja agendar? ${demo.config.services.map((s) => s.name).join(", ")}.`, { stage: "service" });
  } else if (intent === "agendar" || service) {
    if (active) reply("Você já tem uma consulta confirmada nesta conversa. Pode pedir pra remarcar ou cancelar!", { stage: "idle" });
    else if (service) offer(service.id, false, text);
    else reply(`Claro! Qual serviço você deseja agendar? ${demo.config.services.map((s) => s.name).join(", ")}.`, { stage: "service" });
  } else if (intent === "agradecimento") {
    reply("Por nada! Se precisar agendar, remarcar ou tirar alguma dúvida, é só chamar por aqui.");
  } else if (intent === "saudacao" || original.messages.length === 0) {
    reply(`Olá! Seja bem-vindo à ${demo.config.name}. Posso ajudar a agendar, remarcar ou cancelar consultas. Como posso ajudar hoje?`);
  } else {
    reply(`Posso ajudar com agendamentos, remarcações, cancelamentos ou dúvidas sobre a ${demo.config.name}. Os serviços disponíveis são: ${demo.config.services.map((s) => s.name).join(", ")}. Gostaria de ver os horários disponíveis?`);
  }
  return { ...demo, appointments, conversations: demo.conversations.map((item) => (item.id === c.id ? c : item)) };
}
