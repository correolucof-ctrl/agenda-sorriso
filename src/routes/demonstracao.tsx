import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, MessageCircle, RotateCcw, Send, Smartphone } from "lucide-react";
import { Logo } from "@/components/app/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEMO_SLOTS, newPublicDemo, normalizeDemoPhone, replyToPublicDemo } from "@/lib/public-demo";

export const Route = createFileRoute("/demonstracao")({
  head: () => ({ meta: [
    { title: "Central de demonstração | Agenda Sorriso" },
    { name: "description", content: "Experimente o atendimento simulado de uma clínica odontológica, sem conectar o WhatsApp real." },
  ] }),
  component: PublicDemo,
});

function PublicDemo() {
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [demo, setDemo] = useState(newPublicDemo);

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeDemoPhone(phoneInput);
    if (!normalized) { setError("Informe um número brasileiro com DDD, por exemplo +55 62 99999-0000."); return; }
    setError(""); setPhone(normalized); setDemo(newPublicDemo());
  }

  function send(message: string) {
    if (!message.trim()) return;
    setDemo((current) => replyToPublicDemo(current, message));
    setText("");
  }

  function reset() { setDemo(newPublicDemo()); setText(""); }

  return <div className="min-h-screen bg-background">
    <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
      <Link to="/"><Logo /></Link>
      <Button asChild variant="outline" size="sm"><Link to="/"><ArrowLeft aria-hidden /> Voltar ao site</Link></Button>
    </header>
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-5 sm:px-8">
      <p className="text-sm font-semibold text-primary">Central de demonstração</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Experimente o atendimento da clínica</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">Informe um número para identificar a clínica na simulação e converse como se fosse um paciente. Nenhuma conta do WhatsApp é conectada e nenhuma mensagem real é enviada.</p>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-2xl border bg-card p-4 shadow-card sm:p-6" aria-label="Conversa simulada">
          <div className="flex items-center gap-3 border-b pb-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><MessageCircle aria-hidden /></span>
            <div><h2 className="font-semibold">Atendimento simulado</h2><p className="break-all text-sm text-muted-foreground">{phone ?? "Aguardando identificação da clínica"}</p></div>
          </div>
          {!phone ? <p className="py-10 text-sm text-muted-foreground">Identifique a clínica para iniciar a conversa.</p> : <>
            <div className="mt-4 min-h-56 max-h-96 space-y-3 overflow-y-auto rounded-xl bg-chat p-3" role="log" aria-live="polite">
              <div className="w-fit max-w-[90%] rounded-2xl bg-bubble-in px-4 py-2 text-sm">Olá! Escreva como paciente para começar o atendimento de demonstração.</div>
              {demo.messages.map((message, index) => <div key={index} className={message.from === "patient" ? "ml-auto w-fit max-w-[90%] whitespace-pre-line rounded-2xl bg-bubble-out px-4 py-2 text-sm text-bubble-out-foreground" : "w-fit max-w-[90%] whitespace-pre-line rounded-2xl bg-bubble-in px-4 py-2 text-sm"}>
                <span className="mb-1 block text-xs font-semibold">{message.from === "patient" ? "Paciente" : "Agenda Sorriso"}</span>{message.text}
              </div>)}
            </div>
            <form onSubmit={(event) => { event.preventDefault(); send(text); }} className="mt-4 flex gap-2">
              <Input aria-label="Mensagem do paciente" value={text} onChange={(event) => setText(event.target.value)} maxLength={500} placeholder="Ex. Quero marcar uma limpeza" />
              <Button type="submit" disabled={!text.trim()} aria-label="Enviar mensagem simulada"><Send aria-hidden /></Button>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              {(demo.stage === "choose" || demo.stage === "reschedule") && DEMO_SLOTS.map((slot, index) => index !== demo.appointment && <Button key={slot} size="sm" variant="outline" onClick={() => send(String(index + 1))}>{slot}</Button>)}
              {(demo.stage === "confirm" || demo.stage === "cancel") && <><Button size="sm" onClick={() => send("Sim")}>Sim</Button><Button size="sm" variant="outline" onClick={() => send("Não")}>Não</Button></>}
            </div>
          </>}
        </section>
        <aside className="space-y-5">
          <section className="rounded-2xl border bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-semibold"><Smartphone className="size-5 text-primary" aria-hidden /> WhatsApp da clínica</h2>
            {phone ? <div className="mt-4 space-y-3"><p className="text-sm text-muted-foreground">Identificação na simulação</p><p className="font-medium">{phone}</p><Button variant="outline" size="sm" onClick={() => { setPhone(null); setPhoneInput(""); setError(""); reset(); }}>Trocar número</Button></div> :
              <form onSubmit={connect} className="mt-4 space-y-3">
                <Label htmlFor="demo-phone">Número com DDD</Label>
                <Input id="demo-phone" type="tel" autoComplete="off" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} placeholder="+55 62 99999-0000" aria-invalid={!!error} aria-describedby={error ? "phone-error" : undefined} />
                {error && <p id="phone-error" className="text-sm text-destructive">{error}</p>}
                <Button type="submit">Iniciar simulação</Button>
                <Button type="button" variant="outline" onClick={() => { setPhone("+5562999990000"); setError(""); setDemo(newPublicDemo()); }}>Usar número fictício</Button>
              </form>}
            <p className="mt-3 text-xs text-muted-foreground">O número informado permanece nesta página durante a sessão. Não é enviado ao servidor nem vinculado à Meta.</p>
          </section>
          <section className="rounded-2xl border bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-5 text-primary" aria-hidden /> Agenda da demonstração</h2>
            <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">{demo.appointment === null ? "Nenhuma consulta confirmada." : `Limpeza · ${DEMO_SLOTS[demo.appointment]}`}</p>
            {phone && <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => send("Quero agendar uma limpeza")}>Agendar</Button>
              <Button size="sm" variant="outline" onClick={() => send("Quero remarcar minha consulta")}>Remarcar</Button>
              <Button size="sm" variant="outline" onClick={() => send("Quero cancelar minha consulta")}>Cancelar</Button>
              <Button size="sm" variant="ghost" onClick={reset}><RotateCcw aria-hidden /> Reiniciar</Button>
            </div>}
          </section>
        </aside>
      </div>
    </main>
  </div>;
}
