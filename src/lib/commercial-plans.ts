export type BillingPeriod = "monthly" | "annual";

export const COMMERCIAL_PLANS = [
  { id: "essencial", name: "Essencial", monthlyCents: 6900, annualCents: 69000, regularMonthlyCents: 9700, regularAnnualCents: 97000, monthlyCredits: 300 },
  { id: "crescimento", name: "Crescimento", monthlyCents: 12900, annualCents: 129000, regularMonthlyCents: 19700, regularAnnualCents: 197000, monthlyCredits: 800 },
  { id: "profissional", name: "Profissional", monthlyCents: 24900, annualCents: 249000, regularMonthlyCents: 34700, regularAnnualCents: 347000, monthlyCredits: 2000 },
] as const;

export const CREDIT_PACKS = [
  { credits: 100, priceCents: 2900 },
  { credits: 500, priceCents: 9900 },
  { credits: 1000, priceCents: 16900 },
] as const;
export const ANNUAL_ACCESS_MONTHS = 12;
export const CREDIT_RULES = { processedMessage: 1, audioTranscription: 10 } as const;

export function priceFor(plan: typeof COMMERCIAL_PLANS[number], period: BillingPeriod) {
  return period === "annual" ? plan.annualCents : plan.monthlyCents;
}

export function regularPriceFor(plan: typeof COMMERCIAL_PLANS[number], period: BillingPeriod) {
  return period === "annual" ? plan.regularAnnualCents : plan.regularMonthlyCents;
}

export function annualSavings(plan: typeof COMMERCIAL_PLANS[number]) {
  return plan.monthlyCents * ANNUAL_ACCESS_MONTHS - plan.annualCents;
}

export function formatBRL(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 }).format(cents / 100);
}
