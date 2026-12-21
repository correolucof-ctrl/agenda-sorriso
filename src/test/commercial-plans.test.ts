import { describe, expect, it } from "vitest";
import { ANNUAL_ACCESS_MONTHS, annualSavings, COMMERCIAL_PLANS, CREDIT_PACKS, CREDIT_RULES, priceFor, regularPriceFor } from "@/lib/commercial-plans";

describe("Planos comerciais", () => {
  it.each([
    ["essencial", 6900, 69000, 9700, 97000],
    ["crescimento", 12900, 129000, 19700, 197000],
    ["profissional", 24900, 249000, 34700, 347000],
  ] as const)("%s mantém os preços promocionais e regulares definidos", (id, monthly, annual, regularMonthly, regularAnnual) => {
    const plan = COMMERCIAL_PLANS.find((p) => p.id === id);
    if (!plan) throw new Error("Plano ausente");
    expect(priceFor(plan, "monthly")).toBe(monthly);
    expect(priceFor(plan, "annual")).toBe(annual);
    expect(regularPriceFor(plan, "monthly")).toBe(regularMonthly);
    expect(regularPriceFor(plan, "annual")).toBe(regularAnnual);
  });
  it.each(COMMERCIAL_PLANS)("$name oferece 12 meses pelo preço de 10", (plan) => {
    expect(ANNUAL_ACCESS_MONTHS).toBe(12);
    expect(plan.annualCents).toBe(plan.monthlyCents * 10);
    expect(annualSavings(plan)).toBe(plan.monthlyCents * 2);
  });
  it("mantém as franquias iniciais mensais propostas", () => {
    expect(COMMERCIAL_PLANS.map((p) => p.monthlyCredits)).toEqual([300, 800, 2000]);
  });
  it.each([[100, 2900], [500, 9900], [1000, 16900]] as const)("pacote de %i créditos custa %i centavos", (credits, price) => {
    const pack = CREDIT_PACKS.find((p) => p.credits === credits);
    expect(pack?.priceCents).toBe(price);
  });
  it("define o custo de referência por resposta e minuto de áudio", () => {
    expect(CREDIT_RULES.processedMessage).toBe(1);
    expect(CREDIT_RULES.audioTranscription).toBe(10);
  });
});
