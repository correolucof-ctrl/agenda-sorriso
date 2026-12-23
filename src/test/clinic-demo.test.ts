import { describe, expect, it } from "vitest";
import { DEFAULT_DEMO_CLINIC_NAME, DEMO_LIFETIME_MS, demoExpired, demoSlots, newClinicDemo, newDemoConversation, sendDemoMessage, validateDemoConfig } from "@/lib/clinic-demo";

const now = new Date("2026-12-14T12:00:00Z"); // Monday, 09:00 in São Paulo

describe("Demonstração configurável da clínica", () => {
  it("inicia com o nome escolhido ou com o padrão Clínica Sorriso", () => {
    expect(newClinicDemo(now.getTime()).config.name).toBe(DEFAULT_DEMO_CLINIC_NAME);
    expect(newClinicDemo(now.getTime(), "  ").config.name).toBe(DEFAULT_DEMO_CLINIC_NAME);
    expect(newClinicDemo(now.getTime(), "Odonto Exemplo").config.name).toBe("Odonto Exemplo");
  });

  it("expira exatamente após uma hora", () => {
    const demo = newClinicDemo(now.getTime());
    expect(demoExpired(demo, now.getTime() + DEMO_LIFETIME_MS - 1)).toBe(false);
    expect(demoExpired(demo, now.getTime() + DEMO_LIFETIME_MS)).toBe(true);
    expect(sendDemoMessage(demo, demo.conversations[0]!.id, "Oi", new Date(now.getTime() + DEMO_LIFETIME_MS))).toBe(demo);
  });

  it("calcula disponibilidade com horários, intervalos, duração e bloqueios", () => {
    const demo = newClinicDemo(now.getTime());
    demo.config.hours = demo.config.hours.map((h) => ({ ...h, is_open: h.weekday === 1, open_time: "10:00", close_time: "15:00", break_start: "12:00", break_end: "13:00" }));
    demo.config.blocks = [{ id: "block", date: "2026-12-14", start: "10:00", end: "11:00", professionalId: null }];
    const slots = demoSlots(demo, demo.config.services[1]!.id, now);
    const today = slots.filter((s) => s.date === "2026-12-14").map((s) => s.time);
    expect(today).toEqual(["11:00", "13:00", "13:30", "14:00"]);
  });

  it("confirma, impede conflito, remarca e cancela na agenda compartilhada da sessão", () => {
    let demo = newClinicDemo(now.getTime());
    const first = demo.conversations[0]!.id;
    const send = (id: string, message: string) => { demo = sendDemoMessage(demo, id, message, now); };
    send(first, "Quero agendar uma limpeza");
    expect(demo.conversations[0]!.stage).toBe("slot");
    const firstSlot = demo.conversations[0]!.choices[0]!;
    send(first, "1");
    expect(demo.conversations[0]!.stage).toBe("ask_name");
    send(first, "Maria Silva");
    expect(demo.conversations[0]!.stage).toBe("confirm");
    expect(demo.conversations[0]!.patient).toBe("Maria Silva");
    send(first, "Sim");
    expect(demo.appointments[0]?.start).toBe(firstSlot.start);
    expect(demo.appointments[0]?.patient).toBe("Maria Silva");
    const second = newDemoConversation("Paciente B");
    demo = { ...demo, conversations: [...demo.conversations, second] };
    send(second.id, "Quero agendar uma limpeza");
    expect(demo.conversations[1]!.choices.some((s) => s.start === firstSlot.start && s.professionalId === firstSlot.professionalId)).toBe(false);
    send(first, "Quero remarcar minha consulta"); send(first, "1"); send(first, "Sim");
    expect(demo.appointments[0]?.start).not.toBe(firstSlot.start);
    send(first, "Quero cancelar minha consulta"); send(first, "Sim");
    expect(demo.appointments[0]?.status).toBe("cancelled");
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

  it("entende pedido de horários disponíveis, dúvidas de preço e não repete saudação", () => {
    let demo = newClinicDemo(now.getTime(), "Clínica Exemplo");
    const id = demo.conversations[0]!.id;
    demo = sendDemoMessage(demo, id, "ola", now);
    expect(demo.conversations[0]!.messages.at(-1)?.text).toContain("Bem-vindo à Clínica Exemplo");
    demo = sendDemoMessage(demo, id, "quais os horarios disponiveis", now);
    expect(demo.conversations[0]!.stage).toBe("service");
    expect(demo.conversations[0]!.messages.at(-1)?.text).toContain("Qual serviço deseja?");
    demo = sendDemoMessage(demo, id, "Limpeza", now);
    expect(demo.conversations[0]!.stage).toBe("slot");
    expect(demo.conversations[0]!.choices.length).toBeGreaterThan(0);
    demo = sendDemoMessage(demo, id, "quanto custa?", now);
    expect(demo.conversations[0]!.messages.at(-1)?.text).toContain("equipe da clínica");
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
