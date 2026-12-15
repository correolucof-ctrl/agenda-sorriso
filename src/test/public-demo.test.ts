import { describe, expect, it } from "vitest";
import { newPublicDemo, normalizeDemoPhone, replyToPublicDemo } from "@/lib/public-demo";

describe("Central de demonstração", () => {
  it("normaliza telefones brasileiros sem aceitar texto livre", () => {
    expect(normalizeDemoPhone("(62) 99999-0000")).toBe("+5562999990000");
    expect(normalizeDemoPhone("+55 62 99999-0000")).toBe("+5562999990000");
    expect(normalizeDemoPhone("telefone 62 99999-0000")).toBeNull();
    expect(normalizeDemoPhone("123")).toBeNull();
  });

  it("agenda, remarca e cancela somente após confirmação", () => {
    let state = newPublicDemo();
    const send = (message: string) => { state = replyToPublicDemo(state, message); };
    send("Quero agendar uma limpeza");
    expect(state.stage).toBe("choose");
    send("1");
    expect(state.appointment).toBeNull();
    send("Sim");
    expect(state.appointment).toBe(0);
    send("Quero remarcar minha consulta");
    send("2");
    expect(state.appointment).toBe(0);
    send("Sim");
    expect(state.appointment).toBe(1);
    send("Quero cancelar minha consulta");
    send("Não");
    expect(state.appointment).toBe(1);
    send("Quero cancelar minha consulta");
    send("Sim");
    expect(state.appointment).toBeNull();
  });

  it("encaminha urgências e impede uma segunda reserva silenciosa", () => {
    let state = replyToPublicDemo(newPublicDemo(), "Estou com dor muito forte");
    expect(state.messages.at(-1)?.text).toContain("urgência");
    for (const message of ["Quero agendar uma limpeza", "1", "Sim", "Quero agendar uma limpeza"]) state = replyToPublicDemo(state, message);
    expect(state.appointment).toBe(0);
    expect(state.stage).toBe("booked");
  });
});
