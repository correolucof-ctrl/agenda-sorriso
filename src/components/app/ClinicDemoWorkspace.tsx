import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Bot,
  Building2,
  CalendarDays,
  Clock,
  ImagePlus,
  Info,
  LayoutDashboard,
  MessageCircle,
  RotateCcw,
  Send,
  Smartphone,
  SquareX,
  UserCheck,
  Users,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogoMark } from "@/components/app/Logo";
import {
  DEFAULT_DEMO_CLINIC_NAME,
  DEMO_LIFETIME_MS,
  DEMO_TIMEZONE,
  demoExpired,
  demoSlots,
  newClinicDemo,
  sendDemoClinicReply,
  sendDemoMessage,
  setDemoConversationMode,
  type ClinicDemo,
} from "@/lib/clinic-demo";
import { formatSlotLabel, WEEKDAYS } from "@/lib/time";

const MAX_DEMO_AI_REPLIES = 10;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function demoFacts(demo: ClinicDemo): string {
  const services = demo.config.services.map((s) => `${s.name} (${s.duration} min)`).join(", ");
  const pros = demo.config.professionals.map((p) => (p.specialty ? `${p.name} (${p.specialty})` : p.name)).join(", ");
  const days =
    demo.config.hours
      .filter((h) => h.is_open)
      .map((h) => `${h.open_time} às ${h.close_time}`)
      .slice(0, 1)[0] ?? "horário comercial";
  return [
    `Clínica: ${demo.config.name}`,
    `Endereço fictício: ${demo.config.address}`,
    `Serviços cadastrados: ${services}`,
    `Profissionais: ${pros}`,
    `Horário base: segunda a sexta, ${days}`,
  ].join("\n");
}

function ClinicBrandAvatar({ logoDataUrl, name, size = "md" }: { logoDataUrl?: string | null | undefined; name: string; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "size-8 rounded-lg" : "size-11 rounded-xl";
  if (logoDataUrl) {
    return <img src={logoDataUrl} alt={`Logo de ${name}`} className={`${cls} border object-cover bg-white`} />;
  }
  return <LogoMark className={size === "sm" ? "size-8" : "size-11"} />;
}

export function ClinicDemoWorkspace() {
  const [demo, setDemo] = useState<ClinicDemo | null>(null);
  const [started, setStarted] = useState(false);
  const [clinicName, setClinicName] = useState("");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [startError, setStartError] = useState("");
  const [tab, setTab] = useState("atendimento");
  const [conversationId, setConversationId] = useState("");
  const [patientInput, setPatientInput] = useState("");
  const [clinicInput, setClinicInput] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [aiRemaining, setAiRemaining] = useState(MAX_DEMO_AI_REPLIES);
  const [aiTyping, setAiTyping] = useState(false);
  const [now, setNow] = useState(Date.now);

  function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return setLogoDataUrl(null);
    if (!file.type.startsWith("image/")) {
      setStartError("Selecione um arquivo de imagem (PNG, JPG, WebP ou SVG).");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setStartError("A logo deve ter no máximo 2 MB.");
      return;
    }
    setStartError("");
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setLogoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function start(chosenName?: string) {
    const trimmed = (chosenName ?? clinicName).trim();
    if (trimmed.length > 0 && trimmed.length < 3) {
      setStartError("Informe pelo menos 3 caracteres para o nome da clínica.");
      return;
    }
    const fresh = newClinicDemo(Date.now(), trimmed || DEFAULT_DEMO_CLINIC_NAME, logoDataUrl);
    setDemo(fresh);
    setConversationId(fresh.conversations[0]!.id);
    setTab("atendimento");
    setServiceId(fresh.config.services[0]!.id);
    setPatientInput("");
    setClinicInput("");
    setStartError("");
    setAiRemaining(MAX_DEMO_AI_REPLIES);
    setAiTyping(false);
    setNow(Date.now());
    setStarted(true);
  }

  function startFromForm(event: FormEvent) {
    event.preventDefault();
    start(clinicName);
  }

  function end() {
    setDemo(null);
    setConversationId("");
    setPatientInput("");
    setClinicInput("");
    setServiceId("");
    setClinicName("");
    setLogoDataUrl(null);
    setStartError("");
  }

  useEffect(() => {
    if (!demo) return;
    const expires = demo.startedAt + DEMO_LIFETIME_MS;
    const check = () => {
      const time = Date.now();
      setNow(time);
      if (time >= expires) {
        setDemo(null);
        setConversationId("");
        setPatientInput("");
        setClinicInput("");
        setServiceId("");
      }
    };
    const timer = window.setTimeout(check, Math.max(0, expires - Date.now()));
    const ticker = window.setInterval(check, 15_000);
    const clearOnLeave = () => {
      setDemo(null);
      setConversationId("");
      setPatientInput("");
      setClinicInput("");
      setServiceId("");
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pagehide", clearOnLeave);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(ticker);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pagehide", clearOnLeave);
    };
  }, [demo?.startedAt]);

  function update(change: (current: ClinicDemo) => ClinicDemo) {
    setDemo((current) => (current && !demoExpired(current) ? change(current) : null));
  }

  const conversation = demo?.conversations.find((c) => c.id === conversationId);
  const selectedService = demo?.config.services.find((s) => s.id === serviceId) ?? demo?.config.services[0];
  const slots = useMemo(
    () => (tab === "agenda" && demo && selectedService ? demoSlots(demo, selectedService.id, new Date()).slice(0, 10) : []),
    [tab, demo, selectedService],
  );
  const minutes = demo ? Math.max(1, Math.ceil((demo.startedAt + DEMO_LIFETIME_MS - now) / 60_000)) : 0;

  function sendAsPatient(value: string) {
    const trimmed = value.trim();
    if (!trimmed || !conversationId || !demo || demoExpired(demo)) return;
    const next = sendDemoMessage(demo, conversationId, trimmed);
    setDemo(next);
    setPatientInput("");

    const conv = next.conversations.find((c) => c.id === conversationId);
    const lastIdx = conv ? conv.messages.length - 1 : -1;
    const lastMsg = lastIdx >= 0 ? conv?.messages[lastIdx] : null;
    const canPolish =
      aiRemaining > 0 &&
      conv?.mode === "bot" &&
      lastMsg?.from === "assistant" &&
      (conv.stage === "idle" || conv.stage === "service");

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
      .then((res) => (res.ok ? (res.json() as Promise<{ text?: string | null; remaining?: number }>) : null))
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

  function sendAsClinic(value: string) {
    const trimmed = value.trim();
    if (!trimmed || !conversationId || !demo || demoExpired(demo)) return;
    update((current) => sendDemoClinicReply(current, conversationId, trimmed));
    setClinicInput("");
  }

  if (!demo) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <section className="rounded-2xl border bg-card p-6 text-center shadow-card sm:p-8">
          <p className="text-sm font-semibold text-primary">Demonstração interativa</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            {started ? "Demonstração encerrada" : "Veja como o Agenda Sorriso funciona na sua clínica"}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {started
              ? "Os dados temporários foram apagados desta página. Informe o nome (e logo opcional) para abrir uma nova demonstração."
              : "Preparamos uma clínica odontológica completa — com profissionais, pacientes, agenda ativa e conversas prontas para você testar os dois lados (Paciente e Clínica) ao mesmo tempo."}
          </p>
          <form onSubmit={startFromForm} className="mt-6 space-y-4 text-left">
            <div className="space-y-1.5">
              <Label htmlFor="demo-start-name">Nome da sua clínica</Label>
              <Input
                id="demo-start-name"
                value={clinicName}
                maxLength={120}
                autoComplete="off"
                placeholder={`Ex.: ${DEFAULT_DEMO_CLINIC_NAME}`}
                onChange={(e) => {
                  setClinicName(e.target.value);
                  if (startError) setStartError("");
                }}
                aria-invalid={!!startError}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="demo-start-logo">Logo da clínica (opcional)</Label>
              <div className="flex flex-wrap items-center gap-3">
                <ClinicBrandAvatar logoDataUrl={logoDataUrl} name={clinicName || DEFAULT_DEMO_CLINIC_NAME} />
                <label
                  htmlFor="demo-start-logo"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-muted"
                >
                  <ImagePlus className="size-4" aria-hidden />
                  {logoDataUrl ? "Trocar imagem" : "Escolher logo"}
                </label>
                <input
                  id="demo-start-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="sr-only"
                  onChange={handleLogoChange}
                />
                {logoDataUrl && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setLogoDataUrl(null)}>
                    Remover
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">A imagem fica somente no seu navegador durante esta sessão e não é enviada para o servidor.</p>
            </div>

            {startError ? <p className="text-sm text-destructive">{startError}</p> : null}

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button type="submit">{started ? <><RotateCcw aria-hidden /> Nova demonstração</> : "Abrir demonstração"}</Button>
              <Button asChild variant="outline"><Link to="/planos">Conhecer planos</Link></Button>
            </div>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <ClinicBrandAvatar logoDataUrl={demo.config.logoDataUrl} name={demo.config.name} />
          <div>
            <p className="text-sm font-semibold text-primary">Clínica modelo · demonstração guiada</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{demo.config.name}</h1>
            <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="size-3.5" aria-hidden /> Sessão temporária em memória · expira em até {minutes} min
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm"><Link to="/auth">Criar conta da minha clínica</Link></Button>
          <Button variant="outline" size="sm" onClick={end}><SquareX aria-hidden /> Encerrar demonstração</Button>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border bg-primary/5 p-3.5 text-sm text-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p>
          <strong>Como explorar esta demonstração:</strong> esta clínica já vem pré-montada com dentistas, serviços, pacientes e conversas reais de exemplo (somente leitura nas configurações). Na aba <strong>Atendimento</strong> abaixo, você testa os <strong>dois lados ao mesmo tempo</strong>: mande mensagens como <strong>Paciente</strong> à esquerda e veja o painel da <strong>Clínica</strong> responder — ou assuma a conversa pelo lado da clínica para ver a IA pausar automaticamente!
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-muted p-1">
          {([
            ["atendimento", "Atendimento (Cliente × Clínica)", MessageCircle],
            ["agenda", "Agenda", CalendarDays],
            ["pacientes", "Pacientes", Users],
            ["resumo", "Visão geral", LayoutDashboard],
            ["clinica", "Dados da clínica", Building2],
          ] as const).map(([key, label, Icon]) => (
            <TabsTrigger key={key} value={key} className="gap-2">
              <Icon className="size-4" aria-hidden />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="atendimento" className="mt-5 space-y-5">
          {/* Conversation selector strip */}
          <section className="rounded-2xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Escolha uma conversa pré-moldada para testar ou continuar</h2>
                <p className="text-xs text-muted-foreground">
                  Alterne entre um paciente novo, um agendamento em andamento, uma consulta já confirmada ou um caso de urgência com a equipe.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setTab("agenda")}>
                <CalendarDays className="size-4" aria-hidden /> Ver agenda atualizada ({demo.appointments.filter((a) => a.status === "confirmed").length})
              </Button>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {demo.conversations.map((c) => {
                const activeConv = c.id === conversationId;
                const booked = demo.appointments.find((a) => a.id === c.appointmentId && a.status === "confirmed");
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setConversationId(c.id);
                      setPatientInput("");
                      setClinicInput("");
                    }}
                    className={
                      activeConv
                        ? "rounded-xl border-2 border-primary bg-primary/5 p-3 text-left transition-colors"
                        : "rounded-xl border bg-background p-3 text-left transition-colors hover:bg-muted/50"
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{c.patient}</span>
                      <Badge variant={c.mode === "bot" ? "info" : "warning"} className="shrink-0 text-[10px]">
                        {c.mode === "bot" ? "IA ativa" : "Equipe"}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {booked ? `${booked.service} · ${formatSlotLabel(booked.start, DEMO_TIMEZONE)}` : (c.subtitle ?? "Pronto para conversar")}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Simultaneous 2-sided conversation view */}
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {/* LEFT: Patient WhatsApp view */}
            <section className="flex min-w-0 flex-col rounded-2xl border bg-card p-4 shadow-card sm:p-5">
              <div className="flex items-center justify-between gap-2 border-b pb-3">
                <div className="flex items-center gap-2.5">
                  <ClinicBrandAvatar logoDataUrl={demo.config.logoDataUrl} name={demo.config.name} size="sm" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Smartphone className="size-3.5 text-primary" aria-hidden />
                      <h2 className="text-sm font-semibold">Visão do Paciente (WhatsApp)</h2>
                    </div>
                    <p className="text-xs text-muted-foreground">Conversando com <strong>{demo.config.name}</strong> · online</p>
                  </div>
                </div>
                <Badge variant="muted">Lado do cliente</Badge>
              </div>

              <div role="log" aria-live="polite" className="mt-3 min-h-72 max-h-[26rem] space-y-2.5 overflow-y-auto rounded-xl bg-chat p-3">
                {conversation?.messages.filter((m) => m.from !== "system").length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Escreva aqui como se fosse um paciente mandando mensagem no WhatsApp da clínica (ex.: “Oi, estou com dor de dente” ou “Quero agendar uma limpeza”).
                  </p>
                )}
                {conversation?.messages
                  .filter((m) => m.from !== "system")
                  .map((m, index) => (
                    <div
                      key={index}
                      className={
                        m.from === "patient"
                          ? "ml-auto w-fit max-w-[88%] whitespace-pre-line rounded-2xl bg-bubble-out px-3.5 py-2 text-sm text-bubble-out-foreground"
                          : "w-fit max-w-[88%] whitespace-pre-line rounded-2xl bg-bubble-in px-3.5 py-2 text-sm"
                      }
                    >
                      <span className="mb-0.5 block text-[11px] font-semibold">
                        {m.from === "patient" ? conversation.patient : m.from === "clinic" ? `${demo.config.name} (Equipe)` : demo.config.name}
                      </span>
                      {m.text}
                    </div>
                  ))}
                {aiTyping && <p className="text-xs text-muted-foreground">Digitando…</p>}
              </div>

              {/* Contextual quick-reply buttons for the patient */}
              {conversation?.mode === "bot" && conversation.stage === "service" && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {demo.config.services.map((s) => (
                    <Button key={s.id} size="sm" variant="outline" onClick={() => sendAsPatient(s.name)}>
                      {s.name} ({s.duration} min)
                    </Button>
                  ))}
                </div>
              )}
              {conversation?.mode === "bot" && (conversation.stage === "confirm" || conversation.stage === "cancel") && (
                <div className="mt-2.5 flex gap-2">
                  <Button size="sm" onClick={() => sendAsPatient("Sim")}>Sim</Button>
                  <Button size="sm" variant="outline" onClick={() => sendAsPatient("Não")}>Não</Button>
                </div>
              )}
              {conversation?.mode === "bot" && conversation.stage === "slot" && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {conversation.choices.map((s, i) => (
                    <Button key={`${s.start}-${s.professionalId}`} size="sm" variant="outline" onClick={() => sendAsPatient(String(i + 1))}>
                      {i + 1} · {formatSlotLabel(s.start, DEMO_TIMEZONE)}
                    </Button>
                  ))}
                </div>
              )}

              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendAsPatient(patientInput);
                }}
              >
                <Input
                  aria-label="Mensagem do paciente"
                  value={patientInput}
                  maxLength={500}
                  onChange={(e) => setPatientInput(e.target.value)}
                  placeholder="Escreva como paciente..."
                />
                <Button type="submit" disabled={!patientInput.trim()}>
                  <Send className="size-4" aria-hidden /> Enviar
                </Button>
              </form>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Testar rápido:</span>
                {[
                  ["Dor de dente", "Estou com dor de dente"],
                  ["Agendar limpeza", "Quero agendar uma limpeza"],
                  ["Remarcar", "Quero remarcar minha consulta"],
                  ["Cancelar", "Quero cancelar minha consulta"],
                  ["Urgência", "Estou com dor muito forte e inchaço"],
                ].map(([label, text]) => (
                  <Button key={label} size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => sendAsPatient(text!)}>
                    {label}
                  </Button>
                ))}
              </div>

              <p className="mt-2 text-[11px] text-muted-foreground">
                {aiRemaining > 0
                  ? `IA ativa na demonstração (${aiRemaining} de ${MAX_DEMO_AI_REPLIES} respostas livres restantes nesta sessão).`
                  : "Limite de respostas com IA desta sessão atingido; o atendimento segue normalmente no modo padrão."}
              </p>
            </section>

            {/* RIGHT: Clinic panel / WhatsApp Business view */}
            <section className="flex min-w-0 flex-col rounded-2xl border bg-card p-4 shadow-card sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    {conversation?.mode === "bot" ? <Bot className="size-4 text-primary" aria-hidden /> : <UserCheck className="size-4 text-warning" aria-hidden />}
                    <h2 className="text-sm font-semibold">Visão da Clínica (Painel + WhatsApp Business)</h2>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Paciente: <strong>{conversation?.patient}</strong> ·{" "}
                    {conversation?.mode === "bot" ? "Assistente automático respondendo" : "Atendimento humano (IA pausada)"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {conversation?.mode === "bot" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => conversation && update((current) => setDemoConversationMode(current, conversation.id, "human"))}
                    >
                      Assumir atendimento
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => conversation && update((current) => setDemoConversationMode(current, conversation.id, "bot"))}
                    >
                      Devolver ao agente
                    </Button>
                  )}
                </div>
              </div>

              <div className="mt-3 min-h-72 max-h-[26rem] space-y-2.5 overflow-y-auto rounded-xl border bg-muted/30 p-3">
                {conversation?.messages.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Tudo o que o paciente enviar à esquerda aparece aqui em tempo real. Se você responder por este campo (ou pelo WhatsApp Business no celular), a IA pausa automaticamente para não atrapalhar sua equipe.
                  </p>
                )}
                {conversation?.messages.map((m, index) => {
                  if (m.from === "system") {
                    return (
                      <div key={index} className="mx-auto max-w-[92%] rounded-lg border bg-background px-3 py-1.5 text-center text-xs text-muted-foreground">
                        {m.text}
                      </div>
                    );
                  }
                  const fromStaff = m.from === "assistant" || m.from === "clinic";
                  return (
                    <div
                      key={index}
                      className={
                        fromStaff
                          ? "ml-auto w-fit max-w-[88%] whitespace-pre-line rounded-2xl bg-primary/10 px-3.5 py-2 text-sm text-foreground"
                          : "w-fit max-w-[88%] whitespace-pre-line rounded-2xl border bg-background px-3.5 py-2 text-sm"
                      }
                    >
                      <span className="mb-0.5 block text-[11px] font-semibold text-muted-foreground">
                        {m.from === "patient" ? conversation.patient : m.from === "clinic" ? "Recepção da clínica (humano)" : "Assistente IA"}
                      </span>
                      {m.text}
                    </div>
                  );
                })}
              </div>

              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendAsClinic(clinicInput);
                }}
              >
                <Input
                  aria-label="Responder como equipe da clínica"
                  value={clinicInput}
                  maxLength={500}
                  onChange={(e) => setClinicInput(e.target.value)}
                  placeholder="Responder como equipe da clínica (pausa a IA na hora)..."
                />
                <Button type="submit" variant="secondary" disabled={!clinicInput.trim()}>
                  <Send className="size-4" aria-hidden /> Responder
                </Button>
              </form>

              <p className="mt-2.5 text-xs text-muted-foreground">
                <strong>Coexistência WhatsApp Business:</strong> no produto real, quando alguém da recepção responde pelo próprio celular no app WhatsApp Business, o Agenda Sorriso detecta automaticamente e pausa a IA naquela conversa — exatamente como acontece aqui.
              </p>
            </section>
          </div>
        </TabsContent>

        <TabsContent value="agenda" className="mt-5 space-y-5">
          <div className="rounded-xl border bg-muted/40 p-3.5 text-sm text-muted-foreground">
            <strong>Como funciona a agenda:</strong> cada consulta confirmada no atendimento bloqueia o horário na hora (evitando dois pacientes no mesmo horário) e, na versão real, sincroniza automaticamente com o <strong>Google Agenda</strong> da clínica.
          </div>
          <section className="rounded-2xl border bg-card p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Consultas da clínica</h2>
            {demo.appointments.length ? (
              <div className="mt-4 space-y-2">
                {[...demo.appointments]
                  .sort((a, b) => a.start.localeCompare(b.start))
                  .map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                      <div>
                        <strong>{formatSlotLabel(a.start, DEMO_TIMEZONE)}</strong> · {a.service} · {a.professional}
                        <p className="text-muted-foreground">Paciente: {a.patient}</p>
                      </div>
                      <Badge variant={a.status === "confirmed" ? "info" : "muted"}>
                        {a.status === "confirmed" ? "Confirmada" : "Cancelada"}
                      </Badge>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Nenhuma consulta marcada no momento.</p>
            )}
            <Button className="mt-4" variant="outline" onClick={() => setTab("atendimento")}>
              Voltar ao atendimento
            </Button>
          </section>

          <section className="rounded-2xl border bg-card p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Próximos horários livres calculados automaticamente</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              O sistema cruza horários de funcionamento, almoço, duração do procedimento e consultas já marcadas para oferecer apenas horários reais.
            </p>
            <Label className="mt-3 block" htmlFor="slot-service">Filtrar por serviço</Label>
            <select
              id="slot-service"
              className="mt-1 h-10 max-w-full rounded-md border bg-background px-3 text-sm"
              value={selectedService?.id ?? ""}
              onChange={(e) => setServiceId(e.target.value)}
            >
              {demo.config.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.duration} min
                </option>
              ))}
            </select>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {slots.map((s) => (
                <li key={`${s.start}-${s.professionalId}`} className="rounded-lg border p-2.5 text-sm">
                  {formatSlotLabel(s.start, DEMO_TIMEZONE)} · {demo.config.professionals.find((p) => p.id === s.professionalId)?.name}
                </li>
              ))}
            </ul>
            {!slots.length && <p className="mt-3 text-sm text-muted-foreground">Nenhum horário disponível nos próximos 14 dias.</p>}
          </section>
        </TabsContent>

        <TabsContent value="pacientes" className="mt-5 space-y-4">
          <div className="rounded-xl border bg-muted/40 p-3.5 text-sm text-muted-foreground">
            <strong>Cadastro automático:</strong> quando um paciente novo confirma uma consulta pelo WhatsApp, o Agenda Sorriso coleta o nome completo e registra o paciente automaticamente aqui.
          </div>
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="text-lg font-semibold">Pacientes ativos nesta demonstração</h2>
            <div className="mt-3 space-y-2">
              {demo.conversations.map((c) => {
                const booked = demo.appointments.find((a) => a.id === c.appointmentId && a.status === "confirmed");
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{c.patient}</p>
                        <Badge variant={c.mode === "bot" ? "info" : "warning"}>
                          {c.mode === "bot" ? "IA ativa" : "Com a equipe"}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {booked ? `${booked.service} · ${formatSlotLabel(booked.start, DEMO_TIMEZONE)} (${booked.professional})` : (c.subtitle ?? "Sem consulta confirmada")}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setConversationId(c.id);
                        setTab("atendimento");
                      }}
                    >
                      Abrir conversa
                    </Button>
                  </div>
                );
              })}
            </div>
          </section>
        </TabsContent>

        <TabsContent value="resumo" className="mt-5 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Consultas confirmadas", demo.appointments.filter((a) => a.status === "confirmed").length],
              ["Pacientes ativos", demo.conversations.length],
              ["Com IA automática", demo.conversations.filter((c) => c.mode === "bot").length],
              ["Com a equipe", demo.conversations.filter((c) => c.mode === "human").length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border bg-card p-5">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-2 text-3xl font-bold text-primary">{value}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border bg-card p-5 space-y-3">
            <h2 className="text-lg font-semibold">O que muda quando você cria a conta da sua clínica</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>Você configura livremente seus <strong>dentistas, procedimentos, horários, pausas e bloqueios</strong>;</li>
              <li>Conecta o <strong>WhatsApp Business oficial</strong> da sua clínica em poucos minutos mantendo o app funcionando no celular (Coexistência);</li>
              <li>Ativa <strong>Plantão clínico com alertas por e-mail</strong> para urgências, <strong>Google Agenda</strong> e histórico completo de atendimentos;</li>
              <li>Cada clínica tem banco isolado com segurança (RLS) e <strong>14 dias de teste gratuito</strong> após aprovação, sem cartão.</li>
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button onClick={() => setTab("atendimento")}>Voltar ao atendimento</Button>
              <Button asChild variant="outline"><Link to="/planos">Ver planos e preços</Link></Button>
              <Button asChild variant="outline"><Link to="/auth">Criar minha conta</Link></Button>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="clinica" className="mt-5 space-y-4">
          <div className="rounded-xl border bg-muted/40 p-3.5 text-sm text-muted-foreground">
            <strong>Modo somente leitura:</strong> na demonstração os dados abaixo já vêm pré-preenchidos para você testar imediatamente. Na sua conta real do Agenda Sorriso, você edita tudo isso quando quiser.
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border bg-card p-5 space-y-2 text-sm">
              <h2 className="text-base font-semibold">Informações da clínica modelo</h2>
              <p><strong>Nome:</strong> {demo.config.name}</p>
              <p><strong>Endereço:</strong> {demo.config.address}</p>
              <p><strong>Telefone:</strong> {demo.config.phone}</p>
              <div className="pt-2">
                <p className="font-medium">Horários de atendimento:</p>
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                  {demo.config.hours
                    .filter((h) => h.is_open)
                    .map((h) => (
                      <li key={h.weekday}>
                        {WEEKDAYS[h.weekday]}: {h.open_time} às {h.close_time} (intervalo {h.break_start}–{h.break_end})
                      </li>
                    ))}
                </ul>
              </div>
            </section>
            <section className="rounded-2xl border bg-card p-5 space-y-4 text-sm">
              <div>
                <h2 className="text-base font-semibold">Profissionais cadastrados</h2>
                <ul className="mt-2 space-y-1.5">
                  {demo.config.professionals.map((p) => (
                    <li key={p.id} className="rounded-lg border px-3 py-2">
                      <strong>{p.name}</strong>{p.specialty ? ` · ${p.specialty}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="text-base font-semibold">Serviços disponíveis</h2>
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {demo.config.services.map((s) => (
                    <li key={s.id} className="rounded-lg border px-3 py-2">
                      <strong>{s.name}</strong> · {s.duration} min
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        </TabsContent>
      </Tabs>
    </main>
  );
}
