import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getOnCall, saveOnCall, type OnCallConfig } from "@/lib/clinical-on-call.functions";
import { onCallConfigSchema } from "@/lib/clinical-triage";

const fields: Array<[keyof Omit<OnCallConfig, "approved" | "generalGuidance">, string, string]> = [
  ["primaryName", "Responsável principal", "text"], ["primaryPhone", "Telefone principal", "tel"],
  ["primaryEmail", "E-mail principal", "email"], ["secondaryName", "Responsável secundário", "text"],
  ["secondaryPhone", "Telefone secundário", "tel"], ["secondaryEmail", "E-mail secundário", "email"],
  ["professionalName", "Profissional que aprovou as orientações", "text"],
  ["professionalRegistration", "Registro profissional (CRO/UF)", "text"],
];

export function OnCallSettings() {
  const load = useServerFn(getOnCall);
  const save = useServerFn(saveOnCall);
  const [config, setConfig] = useState<OnCallConfig | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [notificationsReady, setNotificationsReady] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setPhase("loading");
    load().then((r) => {
      if (!live) return;
      setConfig(r.config);
      setNotificationsReady(r.notificationConfigured);
      setPhase("ready");
    }).catch(() => { if (live) setPhase("error"); });
    return () => { live = false; };
  }, [load, attempt]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = onCallConfigSchema.safeParse({ ...Object.fromEntries(form), approved: form.get("approved") === "on" });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Confira os campos."); return; }
    setBusy(true);
    try { await save({ data: parsed.data }); setConfig(parsed.data); toast.success("Plantão salvo."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao salvar."); }
    finally { setBusy(false); }
  }
  if (phase === "loading") return <p>Carregando plantão…</p>;
  if (phase === "error") return <div role="alert" className="space-y-3">
    <p>Não foi possível carregar o plantão. Tente novamente antes de editar.</p>
    <Button type="button" onClick={() => setAttempt(n => n + 1)}>Tentar novamente</Button>
  </div>;
  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <h2 className="text-xl font-semibold">Plantão e orientações clínicas</h2>
    <p className="text-sm text-muted-foreground">Informe dois responsáveis distintos. Os alertas usam e-mail quando o serviço de notificações estiver configurado. Os telefones ficam disponíveis para contato manual.</p>
    {!notificationsReady && <p role="alert" className="rounded-md border border-amber-500 p-3 text-sm">Envio externo de alertas ainda não configurado. Solicite à administração da plataforma a configuração do serviço de e-mail.</p>}
    <form key={config ? JSON.stringify(config) : "new"} onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">{fields.map(([name, label, type]) => <div key={name} className="space-y-1">
        <Label htmlFor={name}>{label}</Label><Input id={name} name={name} type={type} required maxLength={name.includes("Email") ? 254 : 120}
          defaultValue={config?.[name] ?? ""} placeholder={type === "tel" ? "+5562999990000" : undefined} />
      </div>)}</div>
      <div className="space-y-1"><Label htmlFor="generalGuidance">Orientação geral aprovada</Label>
        <textarea id="generalGuidance" name="generalGuidance" required minLength={10} maxLength={500} defaultValue={config?.generalGuidance ?? ""}
          className="min-h-24 w-full rounded-md border bg-background p-3 text-sm" />
        <p className="text-xs text-muted-foreground">Texto geral para casos moderados. Não inclua diagnóstico, prescrição ou doses. O responsável clínico deve revisar o conteúdo.</p>
      </div>
      <label className="flex items-start gap-2 text-sm"><input name="approved" type="checkbox" required className="mt-1" />
        Confirmo que o profissional identificado revisou e aprovou esta configuração e a orientação.</label>
      <Button type="submit" disabled={busy}>Salvar e registrar aprovação</Button>
    </form>
  </section>;
}
