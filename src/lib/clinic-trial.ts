import { z } from "zod";

export const trialPlanSchema = z.enum(["essencial", "crescimento", "profissional"]);
export const trialActionSchema = z.object({
  target_clinic: z.string().uuid(),
  trial_action: z.enum(["start", "extend", "suspend", "resume"]),
  selected_plan: trialPlanSchema.nullable(),
}).refine((value) => value.trial_action !== "start" || value.selected_plan !== null, {
  message: "Selecione um plano para iniciar o teste.", path: ["selected_plan"],
});

export const myTrialSchema = z.object({
  started_at: z.string().datetime({ offset: true }), expires_at: z.string().datetime({ offset: true }),
  plan: trialPlanSchema.nullable(), manageable: z.boolean(),
}).nullable();
