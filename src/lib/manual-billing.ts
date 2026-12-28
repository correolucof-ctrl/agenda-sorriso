import { z } from "zod";
import { trialPlanSchema } from "@/lib/clinic-trial";

export const MANUAL_PAYMENT_METHODS = [
  { id: "pix", label: "Pix" },
  { id: "boleto", label: "Boleto" },
  { id: "transferencia", label: "Transferência" },
  { id: "dinheiro", label: "Dinheiro" },
  { id: "outro", label: "Outro" },
] as const;

export const manualPaymentMethodSchema = z.enum(["pix", "boleto", "transferencia", "dinheiro", "outro"]);

export const manualAccessSchema = z.object({
  target_clinic: z.string().uuid(),
  selected_plan: trialPlanSchema,
  paid_until: z.string().datetime({ offset: true }),
  payment_method: manualPaymentMethodSchema,
  amount_cents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  payment_reference: z.string().trim().max(120).nullable().optional(),
});

export const manualPaymentRecordSchema = z.object({
  clinic_id: z.string().uuid(),
  plan: trialPlanSchema,
  paid_until: z.string(),
  method: manualPaymentMethodSchema,
  amount_cents: z.number().int().nullable(),
  created_at: z.string(),
});

export function manualMethodLabel(method: z.infer<typeof manualPaymentMethodSchema>): string {
  return MANUAL_PAYMENT_METHODS.find((item) => item.id === method)?.label ?? method;
}
