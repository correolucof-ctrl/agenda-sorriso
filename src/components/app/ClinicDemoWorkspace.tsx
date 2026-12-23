import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarDays, Clock, MessageCircle, RotateCcw, Settings, SquareX, Users, LayoutDashboard } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DemoClinicSettings } from "@/components/app/DemoClinicSettings";
import { DEFAULT_DEMO_CLINIC_NAME, DEMO_LIFETIME_MS, DEMO_TIMEZONE, demoExpired, demoSlots, newClinicDemo, newDemoConversation, sendDemoMessage, type ClinicDemo } from "@/lib/clinic-demo";
import { formatSlotLabel } from "@/lib/time";

const MAX_DEMO_AI_REPLIES = 10;

function demoFacts(demo: ClinicDemo): string {
  const services = demo.config.services.map((s) => `${s.name} (${s.duration} min)`).join(", ");
  const pros = demo.config.professionals.map((p) => p.name).join(", ");
  const days = demo.config.hours.filter((h) => h.is_open).map((h) => `${h.open_time} às ${h.close_time}`).slice(0, 1)[0] ?? "horário comercial";
  return [
    `Clínica: ${demo.config.name}`,
    `Serviços cadastrados: ${services}`,
    `Profissionais: ${pros}`,
    `Horário base: ${days}`,
  ].join("\n");
}

export function ClinicDemoWorkspace() {
  const [demo, setDemo] = useState<ClinicDemo | null>(null);
  const [started, setStarted] = useState(false);
  const [clinicName, setClinicName] = useState("");
  const [startError, setStartError] = useState("");
  const [tab, setTab] = useState("resumo");
  const [conversationId, setConversationId] = useState("");
  const [patientName, setPatientName] = useState("");
  const [message, setMessage] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [aiRemaining, setAiRemaining] = useState(MAX_DEMO_AI_REPLIES);
  const [aiTyping, setAiTyping] = useState(false);
  const [now, setNow] = useState(Date.now);

  function start(chosenName?: string) {
    const trimmed = (chosenName ?? clinicName).trim();
    if (trimmed.length > 0 && trimmed.length < 3) {
      setStartError("Informe pelo menos 3 caracteres para o nome da clínica.");
      return;
    }
    const fresh = newClinicDemo(Date.now(), trimmed || DEFAULT_DEMO_CLINIC_NAME);
    setDemo(fresh); setConversationId(fresh.conversations[0]!.id); setTab("resumo");
    setServiceId(fresh.config.services[0]!.id); setMessage(""); setPatientName(""); setStartError(""); setAiRemaining(MAX_DEMO_AI_REPLIES); setAiTyping(false); setNow(Date.now()); setStarted(true);
  }
  function startFromForm(event: FormEvent) {
    event.preventDefault();
    start(clinicName);
  }
  function end() { setDemo(null); setConversationId(""); setMessage(""); setPatientName(""); setServiceId(""); setClinicName(""); setStartError(""); }
  useEffect(() => {
    if (!demo) return;
    const expires = demo.startedAt + DEMO_LIFETIME_MS;
    const check = () => {
      const time = Date.now();
      setNow(time);
      if (time >= expires) { setDemo(null); setConversationId(""); setMessage(""); setPatientName(""); setServiceId(""); }
    };
    const timer = window.setTimeout(check, Math.max(0, expires - Date.now()));
    const ticker = window.setInterval(check, 15_000);
    const clearOnLeave = () => { setDemo(null); setConversationId(""); setMessage(""); setPatientName(""); setServiceId(""); };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pagehide", clearOnLeave);
    return () => { window.clearTimeout(timer); window.clearInterval(ticker); document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check); window.removeEventListener("pagehide", clearOnLeave); };
  }, [demo?.startedAt]);

  function update(change: (current: ClinicDemo) => ClinicDemo) {
    setDemo((current) => current && !demoExpired(current) ? change(current) : null);
  }
  const conversation = demo?.conversations.find((c) => c.id === conversationId);
  const selectedService = demo?.config.services.find((s) => s.id === serviceId) ?? demo?.config.services[0];
  const slots = useMemo(() => tab === "agenda" && demo && selectedService ? demoSlots(demo, selectedService.id, new Date()).slice(0, 10) : [], [tab, demo, selectedService]);
  const minutes = demo ? Math.max(1, Math.ceil((demo.startedAt + DEMO_LIFETIME_MS - now) / 60_000)) : 0;

  function send(value: string) {
    const trimmed = value.trim();
    if (!trimmed || !conversationId || !demo || demoExpired(demo)) return;
    const next = sendDemoMessage(demo, conversationId, trimmed);
    setDemo(next);
    setMessage("");

    const conv = next.conversations.find((c) => c.id === conversationId);
    const lastIdx = conv ? conv.messages.length - 1 : -1;
    const lastMsg = lastIdx >= 0 ? conv?.messages[lastIdx] : null;
    const canPolish =
      aiRemaining > 0 &&
      lastMsg?.from === "assistant" &&
      (conv?.stage === "idle" || conv?.stage === "service");

    if (!canPolish || !lastMsg) return;
    const targetConvId = conversationId;
    const targetMsgIndex = lastIdx;
    const draft = lastMsg.text;
    const facts = demoFacts(next);
    setAiTyping(true);
    void fetch("/api/public/demo/polish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientText: trimmed, draft, facts }),
    })
      .then((res) => (res.ok ? res.json() as Promise<{ text?: string | null; remaining?: number }> : null))
      .then((data) => {
        if (!data) return;
        if (typeof data.remaining === "number") setAiRemaining(data.remaining);
        else setAiRemaining((n) => Math.max(0, n - 1));
        if (!data.text) return;
        const polished = data.text;
        update((current) => ({
          ...current,
          conversations: current.conversations.map((item) => {
            if (item.id !== targetConvId) return item;
            const currentMsg = item.messages[targetMsgIndex];
            if (!currentMsg || currentMsg.from !== "assistant" || currentMsg.text !== draft) return item;
            const messages = [...item.messages];
            messages[targetMsgIndex] = { ...currentMsg, text: polished };
            return { ...item, messages };
          }),
        }));
      })
      .catch(() => {})
      .finally(() => setAiTyping(false));
  }
  function addPatient(event: FormEvent) {
    event.preventDefault();
    if (!patientName.trim() || !demo || demoExpired(demo)) return;
    const next = newDemoConversation(patientName);
    update((current) => ({ ...current, conversations: [...current.conversations, next] }));
    setConversationId(next.id); setPatientName(""); setTab("atendimento");
  }
  if (!demo) return <main className="mx-auto max-w-xl px-5 py-16">
    <section className="rounded-2xl border bg-card p-6 text-center shadow-card sm:p-8">
      <p className="text-sm font-semibold text-primary">Demonstração interativa</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{started ? "Demonstração encerrada" : "Teste com o nome da sua clínica"}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {started
          ? "Os dados temporários foram apagados desta página. Escolha um nome para iniciar uma nova demonstração."
          : "Informe o nome da clínica que deseja simular (ou deixe em branco para usar Clínica Sorriso). Nenhum dado é gravado no banco e tudo é apagado ao encerrar, sair ou após 1 hora."}
      </p>
      <form onSubmit={startFromForm} className="mt-6 space-y-4 text-left">
        <div className="space-y-1.5">
          <Label htmlFor="demo-start-name">Nome da clínica</Label>
          <Input
            id="demo-start-name"
            value={clinicName}
            maxLength={120}
            autoComplete="off"
            placeholder={`Ex.: ${DEFAULT_DEMO_CLINIC_NAME}`}
            onChange={(e) => { setClinicName(e.target.value); if (startError) setStartError(""); }}
            aria-invalid={!!startError}
          />
          {startError ? <p className="text-sm text-destructive">{startError}</p> : null}
        </div>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <Button type="submit">{started ? <><RotateCcw aria-hidden /> Nova demonstração</> : "Abrir demonstração"}</Button>
          <Button asChild variant="outline"><Link to="/planos">Conhecer planos</Link></Button>
        </div>
      </form>
    </section>
  </main>;

  return <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-8">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-sm font-semibold text-primary">Ambiente de demonstração</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{demo.config.name}</h1>
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><Clock className="size-4" aria-hidden /> Sessão temporária · expira em até {minutes} min</p>
      </div>
      <Button variant="outline" onClick={end}><SquareX aria-hidden /> Encerrar demonstração</Button>
    </div>
    <p className="mt-4 rounded-xl border bg-muted/40 p-3 text-sm text-muted-foreground">Configure a clínica, simule um paciente e acompanhe a agenda. Os dados ficam somente nesta página e são apagados ao encerrar, sair ou completar uma hora. Não use dados reais de pacientes. Nenhuma mensagem é enviada pelo WhatsApp.</p>
    <Tabs value={tab} onValueChange={setTab} className="mt-6">
      <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-muted p-1">
        {([ ["config", "Configurar clínica", Settings], ["resumo", "Visão geral", LayoutDashboard], ["agenda", "Agenda", CalendarDays], ["atendimento", "Atendimento", MessageCircle], ["pacientes", "Pacientes", Users] ] as const).map(([key, label, Icon]) =>
          <TabsTrigger key={key} value={key} className="gap-2"><Icon className="size-4" aria-hidden />{label}</TabsTrigger>)}
      </TabsList>
      <TabsContent value="config" className="mt-5"><DemoClinicSettings config={demo.config} onSave={(config) => update((current) => ({ ...current, config }))} />
        <Button className="mt-5" onClick={() => setTab("atendimento")}><MessageCircle /> Experimentar atendimento</Button>
      </TabsContent>
      <TabsContent value="resumo" className="mt-5 space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">{[
          ["Consultas confirmadas", demo.appointments.filter((a) => a.status === "confirmed").length],
          ["Pacientes de teste", demo.conversations.length],
          ["Profissionais", demo.config.professionals.length],
        ].map(([label, value]) => <div key={label} className="rounded-2xl border bg-card p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-bold text-primary">{value}</p></div>)}</div>
        <div className="rounded-2xl border bg-card p-5"><h2 className="text-lg font-semibold">Próximos passos</h2><div className="mt-4 flex flex-wrap gap-3"><Button variant="outline" onClick={() => setTab("config")}>Configurar clínica</Button><Button onClick={() => setTab("atendimento")}>Simular atendimento</Button><Button variant="outline" onClick={() => setTab("agenda")}>Ver agenda</Button></div></div>
      </TabsContent>
      <TabsContent value="agenda" className="mt-5 space-y-5">
        <section className="rounded-2xl border bg-card p-4 sm:p-6"><h2 className="text-lg font-semibold">Consultas da clínica</h2>
          {demo.appointments.length ? <div className="mt-4 space-y-2">{[...demo.appointments].sort((a,b) => a.start.localeCompare(b.start)).map((a) => <div key={a.id} className="rounded-xl border p-3 text-sm"><strong>{formatSlotLabel(a.start, DEMO_TIMEZONE)}</strong> · {a.service} · {a.professional}<p className="text-muted-foreground">{a.patient} · {a.status === "confirmed" ? "Confirmada" : "Cancelada"}</p></div>)}</div> : <p className="mt-3 text-sm text-muted-foreground">Nenhuma consulta criada. Simule um agendamento no atendimento.</p>}
          <Button className="mt-4" variant="outline" onClick={() => setTab("atendimento")}>Abrir atendimento</Button>
        </section>
        <section className="rounded-2xl border bg-card p-4 sm:p-6"><h2 className="text-lg font-semibold">Disponibilidade calculada</h2>
          <Label className="mt-3 block" htmlFor="slot-service">Serviço</Label><select id="slot-service" className="mt-1 h-10 max-w-full rounded-md border bg-background px-3" value={selectedService?.id ?? ""} onChange={(e) => setServiceId(e.target.value)}>{demo.config.services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration} min</option>)}</select>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">{slots.map((s) => <li key={`${s.start}-${s.professionalId}`} className="rounded-lg border p-2 text-sm">{formatSlotLabel(s.start, DEMO_TIMEZONE)} · {demo.config.professionals.find((p) => p.id === s.professionalId)?.name}</li>)}</ul>
          {!slots.length && <p className="mt-3 text-sm text-muted-foreground">Nenhum horário disponível nos próximos 14 dias.</p>}
        </section>
      </TabsContent>
      <TabsContent value="atendimento" className="mt-5 grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="min-w-0 rounded-2xl border bg-card p-4 sm:p-6"><h2 className="text-lg font-semibold">Conversa com o agente</h2>
          <Label htmlFor="conversation" className="mt-3 block">Paciente da conversa</Label><select id="conversation" className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={conversationId} onChange={(e) => { setConversationId(e.target.value); setMessage(""); }}>{demo.conversations.map((c) => <option key={c.id} value={c.id}>{c.patient}</option>)}</select>
          <div role="log" aria-live="polite" className="mt-4 min-h-56 max-h-[28rem] space-y-3 overflow-y-auto rounded-xl bg-chat p-3">
            <p className="text-sm text-muted-foreground">Escreva como paciente. Exemplo “Quero agendar uma limpeza à tarde”.</p>
            {conversation?.messages.map((m, index) => <div key={index} className={m.from === "patient" ? "ml-auto w-fit max-w-[90%] whitespace-pre-line rounded-2xl bg-bubble-out px-4 py-2 text-sm text-bubble-out-foreground" : "w-fit max-w-[90%] whitespace-pre-line rounded-2xl bg-bubble-in px-4 py-2 text-sm"}><span className="mb-1 block text-xs font-semibold">{m.from === "patient" ? "Paciente" : demo.config.name}</span>{m.text}</div>)}
            {aiTyping && <p className="text-xs text-muted-foreground">Refinando resposta com IA…</p>}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {aiRemaining > 0
              ? `IA ativa na demonstração (${aiRemaining} de ${MAX_DEMO_AI_REPLIES} respostas livres restantes nesta sessão).`
              : "Limite de respostas com IA desta sessão atingido; o atendimento segue normalmente no modo padrão."}
          </p>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(message); }}><Input aria-label="Mensagem do paciente" value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} placeholder="Digite uma mensagem" /><Button type="submit" disabled={!message.trim()} >Enviar</Button></form>
          {conversation?.stage === "service" && <div className="mt-3 flex flex-wrap gap-2">{demo.config.services.map((s) => <Button key={s.id} size="sm" variant="outline" onClick={() => send(s.name)}>{s.name} ({s.duration} min)</Button>)}</div>}
          {(conversation?.stage === "confirm" || conversation?.stage === "cancel") && <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => send("Sim")}>Sim</Button><Button size="sm" variant="outline" onClick={() => send("Não")}>Não</Button></div>}
          {conversation?.stage === "slot" && <div className="mt-3 flex flex-wrap gap-2">{conversation.choices.map((s, i) => <Button key={`${s.start}-${s.professionalId}`} size="sm" variant="outline" onClick={() => send(String(i + 1))}>{i + 1} · {formatSlotLabel(s.start, DEMO_TIMEZONE)}</Button>)}</div>}
        </section>
        <aside className="space-y-4"><section className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Cenários rápidos</h2><div className="mt-3 flex flex-wrap gap-2">{[ ["Agendar", "Quero agendar uma limpeza"], ["Remarcar", "Quero remarcar minha consulta"], ["Cancelar", "Quero cancelar minha consulta"], ["Urgência", "Estou com dor muito forte e inchaço"] ].map(([label, text]) => <Button key={label} size="sm" variant="outline" onClick={() => send(text!)}>{label}</Button>)}</div></section>
          <section className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Adicionar paciente fictício</h2><form className="mt-3 space-y-2" onSubmit={addPatient}><Label htmlFor="patient-name">Nome de exemplo</Label><Input id="patient-name" value={patientName} maxLength={80} onChange={(e) => setPatientName(e.target.value)} /><Button type="submit" disabled={!patientName.trim()}>Nova conversa</Button></form></section>
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">Pacientes</h2>
            <div className="mt-3 space-y-2">
              {demo.conversations.map((c) => {
                const booked = demo.appointments.find((a) => a.id === c.appointmentId && a.status === "confirmed");
                const activeConv = c.id === conversationId;
                return (
                  <div key={c.id} className={activeConv ? "rounded-xl border border-primary/50 bg-primary/5 p-3 text-sm" : "rounded-xl border p-3 text-sm"}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{c.patient}</span>
                      {!activeConv && (
                        <Button size="sm" variant="ghost" onClick={() => { setConversationId(c.id); setMessage(""); }}>
                          Abrir
                        </Button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {booked
                        ? `${booked.service} · ${formatSlotLabel(booked.start, DEMO_TIMEZONE)}`
                        : "Sem consulta confirmada"}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
          <Button variant="outline" onClick={() => setTab("agenda")}><CalendarDays /> Ver agenda atualizada</Button>
        </aside>
      </TabsContent>
      <TabsContent value="pacientes" className="mt-5 rounded-2xl border bg-card p-5"><h2 className="text-lg font-semibold">Pacientes fictícios</h2><div className="mt-3 space-y-2">{demo.conversations.map((c) => {
        const booked = demo.appointments.find((a) => a.id === c.appointmentId && a.status === "confirmed");
        return <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"><div><p className="font-medium">{c.patient}</p><p className="text-xs text-muted-foreground">{booked ? `${booked.service} · ${formatSlotLabel(booked.start, DEMO_TIMEZONE)}` : "Sem consulta confirmada"}</p></div><Button size="sm" variant="outline" onClick={() => { setConversationId(c.id); setTab("atendimento"); }}>Abrir conversa</Button></div>;
      })}</div></TabsContent>
    </Tabs>
  </main>;
}
