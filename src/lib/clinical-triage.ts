import { z } from "zod";
import { normalize } from "./agent-core";

export const TRIAGE_LEVELS = ["normal", "moderate", "urgent", "emergency"] as const;
export type TriageLevel = typeof TRIAGE_LEVELS[number];
export const TRIAGE_LABELS: Record<TriageLevel, string> = {
  normal: "Normal", moderate: "Moderada", urgent: "Urgente", emergency: "Emergência",
};

// Conservative routing only. This is not a diagnosis or a substitute for clinical review.
export function classifyTriage(text: string): TriageLevel {
  const t = normalize(text);
  if (/((dificuldade|dificil|problema|nao consigo|nao consegue|sem conseguir|falta de ar|sem ar).{0,35}(respir|engol|deglut|falar)|sufoc|inconscien|desmai|sangramento (intenso|forte|que nao para|nao para)|sangra(ndo)? (muito|sem parar)|inchaco.{0,35}(garganta|pescoco)|garganta.{0,25}(inch|fech)|falta de ar|sem ar\b)/.test(t)) return "emergency";
  if (/(dor (muito |bem )?(forte|intensa|insuportavel)|muita dor|dor.{0,20}(piorando|insuportavel)|febre|pus\b|abscesso|rosto.{0,20}inch|inchaco.{0,20}(rosto|aument)|trauma|acidente|dente (caiu|saiu|quebrou)|sangramento|urgente|urgencia|emergencia|nao consigo abrir a boca)/.test(t)) return "urgent";
  if (/(dor|doendo|dolor|inflam|inchad|inchaco|sensibilidade|gengiva|sangr|desconforto|ferida|machuc)/.test(t)) return "moderate";
  return "normal";
}

export const TRIAGE_SAFETY_REPLY = {
  urgent: "Seu relato precisa de avaliação odontológica rápida. Procure um serviço odontológico de urgência. Se houver dificuldade para respirar ou engolir, procure emergência imediatamente. Posso ajudar com o encaminhamento.",
  emergency: "Seu relato pode indicar uma emergência. Procure atendimento de emergência imediatamente. No Brasil, ligue 192 para o SAMU se precisar de socorro. Não espere a resposta da clínica.",
} as const;

const phone = z.string().trim().regex(/^\+[1-9]\d{9,14}$/, "Informe o telefone com código do país.");
export const onCallConfigSchema = z.object({
  primaryName: z.string().trim().min(3).max(120), primaryPhone: phone,
  primaryEmail: z.string().trim().email().max(254),
  secondaryName: z.string().trim().min(3).max(120), secondaryPhone: phone,
  secondaryEmail: z.string().trim().email().max(254),
  professionalName: z.string().trim().min(3).max(120),
  professionalRegistration: z.string().trim().min(3).max(40),
  generalGuidance: z.string().trim().min(10).max(500).refine(isGeneralGuidanceSafe, "Use apenas orientações gerais sem doses ou prescrições."),
  approved: z.literal(true),
}).refine((v) => v.primaryEmail.toLowerCase() !== v.secondaryEmail.toLowerCase()
  && v.primaryPhone !== v.secondaryPhone, { message: "Informe dois contatos distintos.", path: ["secondaryEmail"] });

export function triageRecipient(level: TriageLevel): "primary" | "secondary" | null {
  return level === "normal" ? null : level === "moderate" ? "secondary" : "primary";
}

// Extra guard for clinician-authored general guidance; clinical review is still required.
export function isGeneralGuidanceSafe(value: string): boolean {
  return value.length >= 10 && value.length <= 500 &&
    !/\d|mg\b|ml\b|dose|antibi[oó]tic|ibuprofeno|paracetamol|dipirona|amoxicilina|prescrev|diagn[oó]stic|tome |tomar /i.test(value);
}
