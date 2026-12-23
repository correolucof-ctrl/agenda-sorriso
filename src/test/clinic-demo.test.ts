import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEMO_CLINIC_NAME,
  DEMO_LIFETIME_MS,
  demoExpired,
  demoSlots,
  newClinicDemo,
  newDemoConversation,
  sendDemoClinicReply,
  sendDemoMessage,
  setDemoConversationMode,
  validateDemoConfig,
} from "@/lib/clinic-demo";

const now = new Date("2026-12-14T12:00:00Z"); // Monday, 09:00 in São Paulo

describe("Demonstração pré-moldada da clínica", () => {
  it("inicia pré-moldada com nome, logo opcional, profissionais, serviços, consulta e conversas", () => {
    const defaultDemo = newClinicDemo(now.getTime());
    expect(defaultDemo.config.name).toBe(DEFAULT_DEMO_CLINIC_NAME);
    expect(defaultDemo.config.professionals.length).toBeGreaterThanOrEqual(2);
    expect(defaultDemo.config.services.length).toBeGreaterThanOrEqual(4);
    expect(defaultDemo.appointments.length).toBe(1);
    expect(defaultDemo.conversations.length).toBe(4);

    const customDemo = newClinicDemo(now.getTime(), "Odonto Exemplo", "data:image/png;base64,abc");
    expect(customDemo.config.name).toBe("Odonto Exemplo");
    expect(customDemo.config.logoDataUrl).toBe("data:image/png;base64,abc");
  });

  it("expira exatamente após uma hora", () => {
    const demo = newClinicDemo(now.getTime());
    expect(demoExpired(demo, now.getTime() + DEMO_LIFETIME_MS - 1)).toBe(false);
    expect(demoExpired(demo, now.getTime() + DEMO_LIFETIME_MS)).toBe(true);
    expect(sendDemoMessage(demo, demo.conversations[0]!.id, "Oi", new Date(now.getTime() + DEMO_LIFETIME_MS))).toBe(demo);
  });

  it("calcula disponibilidade com horários, intervalos, duração e bloqueios", () => {
    const demo = newClinicDemo(now.getTime());
    demo.appointments = [];
    demo.config.professionals = [demo.config.professionals[0]!];
    demo.config.hours = demo.config.hours.map((h) => ({
      ...h,
      is_open: h.weekday === 1,
      open_time: "10:00",
      close_time: "15:00",
      break_start: "12:00",
      break_end: "13:00",
    }));
    demo.config.blocks = [{ id: "block", date: "2026-12-14", start: "10:00", end: "11:00", professionalId: null }];
    const slots = demoSlots(demo, demo.config.services[1]!.id, now);
    const today = slots.filter((s) => s.date === "2026-12-14").map((s) => s.time);
    expect(today).toEqual(["11:00", "13:00", "13:30", "14:00"]);
  });

  it("pede nome de paciente novo, confirma, impede conflito, remarca e cancela na agenda", () => {
    let demo = newClinicDemo(now.getTime());
    const first = demo.conversations[0]!.id;
    const send = (id: string, message: string) => {
      demo = sendDemoMessage(demo, id, message, now);
    };
    send(first, "Quero agendar uma limpeza");
    expect(demo.conversations[0]!.stage).toBe("slot");
    const firstSlot = demo.conversations[0]!.choices[0]!;
    send(first, "1");
    expect(demo.conversations[0]!.stage).toBe("ask_name");
    send(first, "Maria Silva");
    expect(demo.conversations[0]!.stage).toBe("confirm");
    expect(demo.conversations[0]!.patient).toBe("Maria Silva");
    send(first, "Sim");
    const booked = demo.appointments.find((a) => a.patient === "Maria Silva");
    expect(booked?.start).toBe(firstSlot.start);

    const second = newDemoConversation("Paciente B");
    demo = { ...demo, conversations: [...demo.conversations, second] };
    send(second.id, "Quero agendar uma limpeza");
    expect(demo.conversations.at(-1)!.choices.some((s) => s.start === firstSlot.start && s.professionalId === firstSlot.professionalId)).toBe(false);

    send(first, "Quero remarcar minha consulta");
    send(first, "1");
    send(first, "Sim");
    expect(demo.appointments.find((a) => a.id === booked!.id)?.start).not.toBe(firstSlot.start);

    send(first, "Quero cancelar minha consulta");
    send(first, "Sim");
    expect(demo.appointments.find((a) => a.id === booked!.id)?.status).toBe("cancelled");
  });

  it("pausa a IA automaticamente quando a equipe responde e permite devolver ao agente", () => {
    let demo = newClinicDemo(now.getTime());
    const bruno = demo.conversations[1]!;
    expect(bruno.mode).toBe("bot");
    demo = sendDemoClinicReply(demo, bruno.id, "Oi Bruno, eu continuo por aqui!", now);
    expect(demo.conversations[1]!.mode).toBe("human");
    const beforeLen = demo.conversations[1]!.messages.length;
    demo = sendDemoMessage(demo, bruno.id, "Beleza, obrigado!", now);
    // Assistant did not reply while paused
    expect(demo.conversations[1]!.messages.slice(beforeLen).some((m) => m.from === "assistant")).toBe(false);
    demo = setDemoConversationMode(demo, bruno.id, "bot");
    expect(demo.conversations[1]!.mode).toBe("bot");
  });

  it("usa informações configuradas e recusa horários inválidos", () => {
    let demo = newClinicDemo(now.getTime());
    demo.config.address = "Rua de Exemplo, 10";
    demo = sendDemoMessage(demo, demo.conversations[0]!.id, "Qual o endereço da clínica?", now);
    expect(demo.conversations[0]!.messages.at(-1)?.text).toContain("Rua de Exemplo, 10");
    expect(validateDemoConfig(demo.config)).toBeNull();
    demo.config.hours[1]!.open_time = "25:00";
    expect(validateDemoConfig(demo.config)).toBeTruthy();
  });

  it("continua o agendamento quando o paciente responde sim após oferta de avaliação", () => {
    let demo = newClinicDemo(now.getTime(), "Clínica Exemplo");
    const id = demo.conversations[0]!.id;
    demo = sendDemoMessage(demo, id, "estou com dor no dente", now);
    expect(demo.conversations[0]!.messages.at(-1)?.text).toMatch(/avalia/i);
    demo = sendDemoMessage(demo, id, "sim", now);
    expect(demo.conversations[0]!.stage).toBe("slot");
    expect(demo.conversations[0]!.choices.length).toBeGreaterThan(0);
  });
});
