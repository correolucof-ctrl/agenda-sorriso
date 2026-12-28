import { useState, type FormEvent } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/app/States";
import { AdminPrivacyQueue } from "@/components/app/PrivacyControls";
import { COMMERCIAL_PLANS } from "@/lib/commercial-plans";
import { MANUAL_PAYMENT_METHODS, manualMethodLabel } from "@/lib/manual-billing";
import { decideCommercialAccess, grantManualAccess, manageClinicTrial, linkClinicWhatsAppNumber, listClinicWhatsAppNumbers, listCommercialApplications, setClinicReminderTemplate, setClinicWhatsAppStatus } from "@/lib/platform-admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: async () => {
    if (import.meta.env["VITE_STANDALONE"] !== "true") throw redirect({ to: "/painel" });
    const applications = await listCommercialApplications();
    if (!applications) throw redirect({ to: "/painel" });
    const numberIntegration = await listClinicWhatsAppNumbers();
    return { applications, numberIntegration };
  },
  component: Administration,
});

const statusLabel = {
  pending: "Pendente",
  approved: "Aprovado",
  rejected: "Rejeitado",
  suspended: "Suspenso",
};

function Administration() {
  const { applications, numberIntegration } = Route.useLoaderData();
  const decide = useServerFn(decideCommercialAccess);
  const grantManual = useServerFn(grantManualAccess);
  const manageTrial = useServerFn(manageClinicTrial);
  const linkNumber = useServerFn(linkClinicWhatsAppNumber);
  const setNumberStatus = useServerFn(setClinicWhatsAppStatus);
  const saveTemplate = useServerFn(setClinicReminderTemplate);
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function updateTrial(clinicId: string, action: "start" | "extend" | "suspend" | "resume", plan: string | null = null) {
    const selected = COMMERCIAL_PLANS.find((item) => item.id === plan)?.id ?? null;
    setBusy(true);
    try {
      await manageTrial({ data: { target_clinic: clinicId, trial_action: action, selected_plan: selected } });
      await router.invalidate();
      toast.success(action === "start" ? "Teste gratuito de 14 dias liberado." : "Teste atualizado.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o teste."); }
    finally { setBusy(false); }
  }

  async function rejectPending(clinicId: string) {
    setBusy(true);
    try {
      await decide({ data: { target_clinic: clinicId, next_status: "rejected", selected_plan: null, expiration: null } });
      await router.invalidate();
      toast.success("Cadastro rejeitado.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível rejeitar o cadastro."); }
    finally { setBusy(false); }
  }

  async function registerManualPayment(event: FormEvent<HTMLFormElement>, clinicId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const plan = COMMERCIAL_PLANS.find(({ id }) => id === form.get("manualPlan"));
    const method = MANUAL_PAYMENT_METHODS.find(({ id }) => id === form.get("manualMethod"));
    const date = form.get("manualPaidUntil");
    const deadline = typeof date === "string" && date ? new Date(`${date}T23:59:59-03:00`) : null;
    const reference = String(form.get("manualReference") ?? "").trim() || null;
    if (!plan || !method || !deadline || !(deadline.getTime() > Date.now())) {
      toast.error("Informe plano, forma de pagamento e uma validade futura.");
      return;
    }
    setBusy(true);
    try {
      await grantManual({
        data: {
          target_clinic: clinicId,
          selected_plan: plan.id,
          paid_until: deadline.toISOString(),
          payment_method: method.id,
          payment_reference: reference,
        },
      });
      await router.invalidate();
      toast.success("Pagamento manual registrado e acesso liberado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível registrar o pagamento manual.");
    } finally {
      setBusy(false);
    }
  }

  async function decideApplication(event: FormEvent<HTMLFormElement>, clinicId: string) {
    event.preventDefault();
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    if (action !== "approved" && action !== "rejected" && action !== "suspended") return;
    const form = new FormData(event.currentTarget);
    const plan = COMMERCIAL_PLANS.find(({ id }) => id === form.get("plan"));
    const date = form.get("expiration");
    const deadline = typeof date === "string" && date ? new Date(`${date}T23:59:59-03:00`) : null;
    if (action === "approved" && (!plan || !deadline || !(deadline.getTime() > Date.now()))) {
      toast.error("Informe um plano e um vencimento futuro.");
      return;
    }
    const expiration = deadline && Number.isFinite(deadline.getTime()) ? deadline.toISOString() : null;
    setBusy(true);
    try {
      await decide({ data: { target_clinic: clinicId, next_status: action, selected_plan: plan?.id ?? null, expiration } });
      await router.invalidate();
      toast.success("Decisão registrada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível registrar a decisão.");
    } finally {
      setBusy(false);
    }
  }

  async function linkOfficialNumber(event: FormEvent<HTMLFormElement>, clinicId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const phoneId = String(values.get("phoneId") ?? "").trim();
    const accessToken = String(values.get("accessToken") ?? "").trim();
    setBusy(true);
    try {
      const result = await linkNumber({ data: { clinicId, phoneId, accessToken } });
      form.reset();
      await router.invalidate();
      toast.success(`Número ${result.displayPhone} vinculado. Ative após conferir a configuração.`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível vincular o número."); }
    finally { setBusy(false); }
  }

  async function changeNumberStatus(clinicId: string, status: "active" | "paused") {
    setBusy(true);
    try {
      await setNumberStatus({ data: { clinicId, status } });
      await router.invalidate();
      toast.success(status === "active" ? "Número ativado." : "Número pausado.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível mudar o número."); }
    finally { setBusy(false); }
  }

  async function saveReminderTemplate(event: FormEvent<HTMLFormElement>, clinicId: string) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await saveTemplate({ data: { clinicId, templateName: String(values.get("templateName") ?? "").trim(),
        language: String(values.get("language") ?? "pt_BR") as "pt_BR" } });
      await router.invalidate();
      toast.success("Modelo de lembrete salvo. Envios continuam desativados até a liberação.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar o modelo."); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <PageHeader title="Administração de clínicas" description="Acompanhe os cadastros e registre decisões de acesso comercial." />
      {applications.length === 0 && <p className="text-muted-foreground">Nenhum cadastro comercial recebido.</p>}
      <div className="grid gap-4">
        {applications.map((clinic) => {
          const number = numberIntegration.numbers.find((item) => item.clinic_id === clinic.clinic_id);
          return (
          <Card key={clinic.clinic_id}>
            <CardHeader>
              <CardTitle>{clinic.clinic_name}</CardTitle>
              <p className="break-words text-sm text-muted-foreground">{clinic.responsible_name} · {clinic.contact_email} · {statusLabel[clinic.status]}</p>
            </CardHeader>
              <CardContent>
                {clinic.trial?.manageable ? <div className="space-y-3">
                  <p className="text-sm">Teste gratuito · {clinic.plan ?? "Plano"} · até {new Date(clinic.trial.expires_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
                  <div className="flex flex-wrap gap-2">
                    {clinic.status === "approved" && <><Button disabled={busy} onClick={() => updateTrial(clinic.clinic_id, "extend")}>Prorrogar 14 dias</Button>
                      <Button variant="outline" disabled={busy} onClick={() => updateTrial(clinic.clinic_id, "suspend")}>Suspender teste</Button></>}
                    {clinic.status === "suspended" && <Button disabled={busy || new Date(clinic.trial.expires_at).getTime() <= Date.now()} onClick={() => updateTrial(clinic.clinic_id, "resume")}>Reativar teste</Button>}
                  </div>
                </div> : !clinic.trial && (clinic.status === "pending" || clinic.status === "rejected") ?
                <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
                  event.preventDefault();
                  void updateTrial(clinic.clinic_id, "start", String(new FormData(event.currentTarget).get("plan") ?? ""));
                }}>
                  <label className="grid gap-1 text-sm">Plano do teste
                    <select name="plan" defaultValue="essencial" className="h-9 rounded-md border bg-background px-2">
                      {COMMERCIAL_PLANS.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                    </select>
                  </label>
                  <Button type="submit" disabled={busy}>Liberar teste de 14 dias</Button>
                  {clinic.status === "pending" && <Button type="button" variant="outline" disabled={busy} onClick={() => rejectPending(clinic.clinic_id)}>Rejeitar</Button>}
                </form> : <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => decideApplication(event, clinic.clinic_id)}>
                <label className="grid gap-1 text-sm">
                  Plano
                  <select name="plan" defaultValue={clinic.plan ?? ""} className="h-9 rounded-md border bg-background px-2">
                    <option value="">Selecione</option>
                    {COMMERCIAL_PLANS.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  Vencimento
                  <Input type="date" name="expiration" defaultValue={clinic.expires_at ? new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date(clinic.expires_at)) : ""} />
                </label>
                <Button type="submit" value="approved" disabled={busy}>{clinic.status === "suspended" ? "Reativar (Stripe)" : "Aprovar (Stripe)"}</Button>
                <Button type="submit" value="suspended" variant="outline" disabled={busy || clinic.status !== "approved"}>Suspender</Button>
                <Button type="submit" value="rejected" variant="outline" disabled={busy || clinic.status === "rejected"}>Rejeitar</Button>
              </form>}
              <div className="mt-5 border-t pt-5">
                <h3 className="font-semibold">Pagamento manual (Pix / boleto)</h3>
                {clinic.manualPayment && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Último registro: {manualMethodLabel(clinic.manualPayment.method)} · {clinic.manualPayment.plan} · pago até{" "}
                    {new Date(clinic.manualPayment.paid_until).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                  </p>
                )}
                <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(event) => registerManualPayment(event, clinic.clinic_id)}>
                  <label className="grid gap-1 text-sm">
                    Plano
                    <select name="manualPlan" defaultValue={clinic.plan ?? "essencial"} className="h-9 rounded-md border bg-background px-2">
                      {COMMERCIAL_PLANS.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm">
                    Forma
                    <select name="manualMethod" defaultValue="pix" className="h-9 rounded-md border bg-background px-2">
                      {MANUAL_PAYMENT_METHODS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm">
                    Pago até
                    <Input
                      type="date"
                      name="manualPaidUntil"
                      defaultValue={new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date(Date.now() + 30 * 86_400_000))}
                    />
                  </label>
                  <label className="grid min-w-44 flex-1 gap-1 text-sm">
                    Referência (opcional)
                    <Input name="manualReference" maxLength={120} placeholder="Ex.: Pix 28/12" autoComplete="off" />
                  </label>
                  <Button type="submit" variant="outline" disabled={busy}>Liberar / renovar</Button>
                </form>
                <p className="mt-2 text-xs text-muted-foreground">Libera a clínica sem Stripe e renova a franquia mensal de créditos enquanto o prazo estiver vigente.</p>
              </div>
              <div className="mt-5 border-t pt-5">
                <h3 className="font-semibold">WhatsApp oficial da clínica</h3>
                {!numberIntegration.configured ? <p className="mt-2 text-sm text-muted-foreground">A conexão de números será liberada após configurar a chave protegida do servidor.</p> : <>
                {number ? <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                  <span>{number.display_phone} · {number.status === "active" ? "Ativo" : number.status === "paused" ? "Pausado" : "Pendente"}</span>
                  <Button size="sm" variant="outline" disabled={busy || clinic.status !== "approved"} onClick={() => changeNumberStatus(clinic.clinic_id, number.status === "active" ? "paused" : "active")}>
                    {number.status === "active" ? "Pausar número" : "Ativar número"}
                  </Button>
                </div> : <p className="mt-1 text-sm text-muted-foreground">Nenhum número vinculado. Cada clínica usa o próprio número oficial.</p>}
                <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(event) => linkOfficialNumber(event, clinic.clinic_id)}>
                  <label className="grid gap-1 text-sm">ID do número na Meta<Input name="phoneId" inputMode="numeric" required autoComplete="off" /></label>
                  <label className="grid min-w-52 flex-1 gap-1 text-sm">Token da Meta<Input name="accessToken" type="password" required autoComplete="off" /></label>
                  <Button type="submit" variant="outline" disabled={busy}>{number ? "Substituir vínculo" : "Vincular número"}</Button>
                </form>
                {number && <form key={`${number.phone_number_id}:${number.reminder_template_name ?? ""}`} className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => saveReminderTemplate(event, clinic.clinic_id)}>
                  <label className="grid min-w-52 flex-1 gap-1 text-sm">Modelo de lembrete aprovado na Meta<Input name="templateName" required autoComplete="off" defaultValue={number.reminder_template_name ?? ""} placeholder="lembrete_consulta" /></label>
                  <label className="grid gap-1 text-sm">Idioma<select name="language" defaultValue={number.reminder_template_language} className="h-9 rounded-md border bg-background px-2"><option value="pt_BR">Português (Brasil)</option><option value="en_US">English</option><option value="es_ES">Español</option></select></label>
                  <Button type="submit" variant="outline" disabled={busy}>Salvar modelo</Button>
                </form>}
                {number && <p className="mt-1 text-xs text-muted-foreground">Use um modelo aprovado pela Meta com uma única variável no corpo: {"{{1}}"} receberá a data e hora da consulta. Salvar o nome não ativa envios.</p>}
                <p className="mt-2 text-xs text-muted-foreground">O token é enviado somente ao servidor do Agenda Sorriso, verificado na Meta e armazenado criptografado. Não o envie por chat.</p>
                </>}
              </div>
            </CardContent>
          </Card>
        ); })}
      </div>
      <AdminPrivacyQueue />
    </div>
  );
}
