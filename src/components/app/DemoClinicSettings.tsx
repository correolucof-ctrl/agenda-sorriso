import { useState, type FormEvent } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { demoId, validateDemoConfig, type ClinicDemoConfig } from "@/lib/clinic-demo";
import { WEEKDAYS } from "@/lib/time";

export function DemoClinicSettings({ config, onSave }: { config: ClinicDemoConfig; onSave: (config: ClinicDemoConfig) => void }) {
  const [draft, setDraft] = useState(() => structuredClone(config));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const update = (next: ClinicDemoConfig) => { setDraft(next); setSaved(false); setError(""); };
  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateDemoConfig(draft);
    if (problem) { setError(problem); return; }
    onSave(draft); setSaved(true);
  }
  return <form onSubmit={submit} className="space-y-7">
    <section className="rounded-2xl border bg-card p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Dados da clínica</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {([ ["name", "Nome da clínica"], ["phone", "Telefone da clínica (opcional)"], ["address", "Endereço (opcional)"] ] as const).map(([key, label]) => <div key={key} className="space-y-2">
          <Label htmlFor={`demo-${key}`}>{label}</Label><Input id={`demo-${key}`} value={draft[key]} maxLength={key === "phone" ? 20 : 120} autoComplete="off" onChange={(e) => update({ ...draft, [key]: e.target.value })} />
        </div>)}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Use informações fictícias. O telefone identifica a clínica nesta página e não conecta o WhatsApp.</p>
    </section>
    <section className="rounded-2xl border bg-card p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Horário de funcionamento</h2>
      <p className="mt-1 text-sm text-muted-foreground">Configure abertura, fechamento e intervalo de cada dia. Horário de Brasília.</p>
      <div className="mt-4 space-y-3">{draft.hours.map((h, index) => <div key={h.weekday} className="grid grid-cols-2 items-end gap-2 rounded-xl border p-3 sm:grid-cols-5">
        <label className="col-span-2 flex items-center gap-2 text-sm font-medium sm:col-span-1"><input type="checkbox" checked={h.is_open} onChange={(e) => update({ ...draft, hours: draft.hours.map((r, i) => i === index ? { ...r, is_open: e.target.checked } : r) })} />{WEEKDAYS[h.weekday]}</label>
        {([ ["open_time", "Abre"], ["close_time", "Fecha"], ["break_start", "Início intervalo"], ["break_end", "Fim intervalo"] ] as const).map(([key, label]) => <label key={key} className="min-w-0 space-y-1 text-xs text-muted-foreground">{label}
          <Input type="time" disabled={!h.is_open} value={h[key] ?? ""} onChange={(e) => update({ ...draft, hours: draft.hours.map((r, i) => i === index ? { ...r, [key]: e.target.value || (key.startsWith("break") ? null : "") } : r) })} />
        </label>)}
      </div>)}</div>
    </section>
    <section className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border bg-card p-4 sm:p-6">
        <h2 className="text-lg font-semibold">Profissionais</h2>
        <div className="mt-4 space-y-3">{draft.professionals.map((p, index) => <div key={p.id} className="flex items-end gap-2">
          <div className="min-w-0 flex-1 space-y-2"><label className="block space-y-1 text-sm">Nome do profissional<Input value={p.name} maxLength={80} onChange={(e) => update({ ...draft, professionals: draft.professionals.map((r, i) => i === index ? { ...r, name: e.target.value } : r) })} /></label>
          <label className="block space-y-1 text-sm">Especialidade (opcional)<Input value={p.specialty ?? ""} maxLength={80} onChange={(e) => update({ ...draft, professionals: draft.professionals.map((r, i) => i === index ? { ...r, specialty: e.target.value } : r) })} /></label></div>
          <Button type="button" variant="ghost" size="icon" aria-label="Remover profissional" disabled={draft.professionals.length <= 1} onClick={() => update({ ...draft, professionals: draft.professionals.filter((r) => r.id !== p.id), blocks: draft.blocks.filter((b) => b.professionalId !== p.id) })}><Trash2 /></Button>
        </div>)}</div>
        <Button type="button" variant="outline" className="mt-4" onClick={() => update({ ...draft, professionals: [...draft.professionals, { id: demoId(), name: "" }] })}><Plus /> Adicionar profissional</Button>
      </div>
      <div className="rounded-2xl border bg-card p-4 sm:p-6">
        <h2 className="text-lg font-semibold">Serviços e duração</h2>
        <div className="mt-4 space-y-3">{draft.services.map((s, index) => <div key={s.id} className="flex items-end gap-2">
          <label className="min-w-0 flex-1 space-y-1 text-sm">Serviço<Input value={s.name} maxLength={80} onChange={(e) => update({ ...draft, services: draft.services.map((r, i) => i === index ? { ...r, name: e.target.value } : r) })} /></label>
          <label className="w-24 space-y-1 text-sm">Minutos<Input type="number" min={5} max={240} value={s.duration} onChange={(e) => update({ ...draft, services: draft.services.map((r, i) => i === index ? { ...r, duration: Number(e.target.value) } : r) })} /></label>
          <Button type="button" variant="ghost" size="icon" aria-label="Remover serviço" disabled={draft.services.length <= 1} onClick={() => update({ ...draft, services: draft.services.filter((r) => r.id !== s.id) })}><Trash2 /></Button>
        </div>)}</div>
        <Button type="button" variant="outline" className="mt-4" onClick={() => update({ ...draft, services: [...draft.services, { id: demoId(), name: "", duration: 30 }] })}><Plus /> Adicionar serviço</Button>
      </div>
    </section>
    <section className="rounded-2xl border bg-card p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Bloqueios de agenda</h2>
      <p className="mt-1 text-sm text-muted-foreground">Reserve um período indisponível para toda a clínica ou um profissional.</p>
      <div className="mt-4 space-y-3">{draft.blocks.map((b, index) => <div key={b.id} className="grid items-end gap-2 rounded-xl border p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.5fr_auto]">
        {([ ["date", "Data", "date"], ["start", "Início", "time"], ["end", "Fim", "time"] ] as const).map(([key, label, type]) => <label key={key} className="min-w-0 space-y-1 text-sm">{label}<Input type={type} value={b[key]} onChange={(e) => update({ ...draft, blocks: draft.blocks.map((r, i) => i === index ? { ...r, [key]: e.target.value } : r) })} /></label>)}
        <label className="space-y-1 text-sm">Profissional<select className="h-10 w-full rounded-md border bg-background px-2" value={b.professionalId ?? ""} onChange={(e) => update({ ...draft, blocks: draft.blocks.map((r, i) => i === index ? { ...r, professionalId: e.target.value || null } : r) })}>
          <option value="">Toda a clínica</option>{draft.professionals.map((p) => <option key={p.id} value={p.id}>{p.name || "Sem nome"}</option>)}
        </select></label>
        <Button type="button" variant="ghost" size="icon" aria-label="Remover bloqueio" onClick={() => update({ ...draft, blocks: draft.blocks.filter((r) => r.id !== b.id) })}><Trash2 /></Button>
      </div>)}</div>
      <Button type="button" variant="outline" className="mt-4" onClick={() => update({ ...draft, blocks: [...draft.blocks, { id: demoId(), date: "", start: "12:00", end: "13:00", professionalId: null }] })}><Plus /> Adicionar bloqueio</Button>
    </section>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {saved && <p role="status" className="text-sm text-success">Configuração salva nesta demonstração.</p>}
    <Button type="submit"><Save /> Salvar configuração</Button>
  </form>;
}
