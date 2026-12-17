import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { acknowledgeClinicalAlert, getClinicalAlerts } from "@/lib/clinical-on-call.functions";
import { TRIAGE_LABELS } from "@/lib/clinical-triage";

const deliveryLabels: Record<string, string> = { pending: "pendente", sending: "em envio", sent: "enviado", failed: "falhou", cancelled: "cancelado" };
export function ClinicalAlertCenter({ clinicId }: { clinicId: string }) {
  const load = useServerFn(getClinicalAlerts);
  const acknowledge = useServerFn(acknowledgeClinicalAlert);
  const queryKey = ["clinical-alerts", clinicId];
  const query = useQuery({ queryKey, queryFn: () => load(), refetchInterval: 15_000 });
  const cache = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const pending = (query.data ?? []).filter((a) => !a.acknowledged_at)
    .sort((a, b) => ["emergency", "urgent", "moderate"].indexOf(a.priority) - ["emergency", "urgent", "moderate"].indexOf(b.priority));
  async function confirm(id: string) {
    setBusy(id);
    try { await acknowledge({ data: { id } }); await cache.invalidateQueries({ queryKey }); toast.success("Recebimento confirmado."); }
    catch { toast.error("Não foi possível confirmar o recebimento."); }
    finally { setBusy(null); }
  }
  return <section className="mb-5 space-y-3 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Alertas clínicos</h2><Badge variant="outline">{pending.length} pendente(s)</Badge></div>
    {query.isError && <p role="alert" className="text-sm text-destructive">Não foi possível consultar os alertas.</p>}
    {!query.isLoading && !query.isError && !pending.length && <p className="text-sm text-muted-foreground">Nenhum alerta aguardando confirmação.</p>}
    {pending.map((a) => <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <div><Badge variant={a.priority === "moderate" ? "warning" : "danger"}>{TRIAGE_LABELS[a.priority]}</Badge>
        <p className="mt-1 text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
          {a.escalated_at ? " · Escalonado" : ""}</p>
        <p className="text-xs text-muted-foreground">{Object.entries(a.delivery).length
          ? Object.entries(a.delivery).map(([who, state]) => `${who === "primary" ? "Principal" : "Secundário"}: ${deliveryLabels[state] ?? state}`).join(" · ")
          : "Sem envio externo registrado"}</p></div>
      <div className="flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link to="/conversas" search={{ id: a.conversation_id }}>Ver conversa</Link></Button>
        <Button size="sm" disabled={!!busy} onClick={() => confirm(a.id)}>Confirmar recebimento</Button></div>
    </div>)}
  </section>;
}
