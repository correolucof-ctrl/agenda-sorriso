import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptCurrentTerms, getPrivacyOverview, requestPrivacy, listPrivacyRequests, reviewPrivacyRequest,
  PRIVACY_LABELS, PRIVACY_STATUS, type AdminPrivacyRequest, type CommercialTerms, type PrivacyKind, type PrivacyRequest } from "@/lib/privacy.functions";

export function PrivacyControls() {
  const load = useServerFn(getPrivacyOverview);
  const accept = useServerFn(acceptCurrentTerms);
  const request = useServerFn(requestPrivacy);
  const [terms, setTerms] = useState<CommercialTerms | null>(null);
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    try { const result = await load(); setTerms(result.terms); setRequests(result.requests); setFailed(false); }
    catch { setFailed(true); }
    finally { setLoaded(true); }
  }
  useEffect(() => { void refresh(); }, [load]);
  async function submitTerms(event: FormEvent) {
    event.preventDefault();
    if (!terms || !checked) return;
    setBusy(true);
    try { await accept({ data: { version: terms.version, accepted: true } }); setChecked(false); await refresh(); toast.success("Aceite registrado."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao registrar aceite."); }
    finally { setBusy(false); }
  }
  async function submitRequest(kind: PrivacyKind) {
    setBusy(true);
    try { await request({ data: { kind } }); await refresh(); toast.success("Solicitação registrada para análise."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao registrar solicitação."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-5 border-t pt-6">
    <div><h2 className="text-lg font-semibold">Termos e privacidade</h2><p className="mt-1 text-sm text-muted-foreground">Consulte os termos vigentes e acompanhe pedidos sobre os dados da clínica.</p></div>
    {!loaded ? <p className="text-sm text-muted-foreground">Carregando controles…</p> : failed ? <div><p className="text-sm text-destructive">Não foi possível carregar os controles.</p><Button variant="outline" onClick={() => void refresh()}>Tentar novamente</Button></div> : <>
      {terms ? <form onSubmit={submitTerms} className="space-y-3 rounded-xl border p-4">
        <h3 className="font-semibold">Termos comerciais · versão {terms.version}</h3>
        <div className="max-h-64 overflow-y-auto whitespace-pre-wrap text-sm leading-6">{terms.body}</div>
        {terms.accepted ? <p className="text-sm text-primary">Aceite registrado para esta versão.</p> : <>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} required /> Li e aceito os termos desta versão.</label>
          <Button type="submit" disabled={busy || !checked}>Registrar aceite</Button>
        </>}
      </form> : <p className="rounded-xl border p-4 text-sm text-muted-foreground">Os termos comerciais ainda não foram publicados. A contratação permanece indisponível até sua aprovação.</p>}
      <div className="space-y-3"><h3 className="font-semibold">Solicitações de privacidade</h3>
        <p className="text-sm text-muted-foreground">Os pedidos são analisados pela equipe. Uma solicitação de exclusão não apaga dados automaticamente.</p>
        <div className="flex flex-wrap gap-2">{(Object.keys(PRIVACY_LABELS) as PrivacyKind[]).map((kind) =>
          <Button key={kind} type="button" variant="outline" disabled={busy || requests.some((r) => r.kind === kind && ["pending", "reviewing"].includes(r.status))} onClick={() => void submitRequest(kind)}>{PRIVACY_LABELS[kind]}</Button>)}</div>
        {requests.map((r) => <p key={r.id} className="text-sm">{PRIVACY_LABELS[r.kind]} · {PRIVACY_STATUS[r.status]} · {new Date(r.created_at).toLocaleDateString("pt-BR")}</p>)}
      </div>
    </>}
  </section>;
}

export function AdminPrivacyQueue() {
  const load = useServerFn(listPrivacyRequests);
  const review = useServerFn(reviewPrivacyRequest);
  const [rows, setRows] = useState<AdminPrivacyRequest[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    try { setRows(await load()); setFailed(false); } catch { setFailed(true); }
  }
  useEffect(() => { void refresh(); }, [load]);
  async function update(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const status = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    if (status !== "reviewing" && status !== "completed" && status !== "rejected") return;
    const note = String(data.get("note") ?? "").trim();
    if (status !== "reviewing" && note.length < 8) { toast.error("Informe uma justificativa com pelo menos 8 caracteres."); return; }
    setBusy(true);
    try { await review({ data: { id, status, note } }); await refresh(); toast.success("Solicitação atualizada."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao atualizar solicitação."); }
    finally { setBusy(false); }
  }
  return <section className="mt-8 space-y-4"><h2 className="text-xl font-semibold">Solicitações de privacidade</h2>
    <p className="text-sm text-muted-foreground">Confira a identidade e a autorização antes de atender. Registre apenas a justificativa operacional, sem dados clínicos.</p>
    {failed ? <Button variant="outline" onClick={() => void refresh()}>Recarregar solicitações</Button> : rows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma solicitação registrada.</p> : rows.map((r) =>
      <div key={r.id} className="space-y-3 rounded-xl border p-4"><p className="font-semibold">{r.clinic_name} · {PRIVACY_LABELS[r.kind]}</p><p className="text-sm text-muted-foreground">{PRIVACY_STATUS[r.status]} · {new Date(r.created_at).toLocaleDateString("pt-BR")}</p>
        {["pending", "reviewing"].includes(r.status) && <form onSubmit={(event) => void update(event, r.id)} className="space-y-2">
          <input name="note" maxLength={500} placeholder="Justificativa sem dados pessoais" aria-label="Justificativa da análise" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" value="reviewing" disabled={busy}>Em análise</Button><Button size="sm" value="completed" disabled={busy}>Concluir</Button><Button size="sm" variant="outline" value="rejected" disabled={busy}>Recusar</Button></div>
        </form>}
      </div>)}
  </section>;
}
