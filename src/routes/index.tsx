import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BellRing, CalendarCheck2, CalendarClock, CircleSlash, MessageCircle, Mic, Phone, ShieldAlert, Settings, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/app/Logo";
import { InstallAppButton } from "@/components/app/InstallAppButton";
import { WHATSAPP_DISPLAY, whatsappChatLink } from "@/lib/clinic-contact";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Agenda Sorriso | Atendimento odontológico e agenda inteligente" },
      {
        name: "description",
        content: "Conheça o Agenda Sorriso: atendimento, agendamento e gestão de consultas para clínicas odontológicas. Teste a demonstração gratuita na página inicial.",
      },
      { property: "og:title", content: "Agenda Sorriso | Agente de atendimento odontológico 24h" },
      { property: "og:description", content: "Conheça os planos e experimente a demonstração interativa do atendimento e agendamento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const CAPABILITIES = [
  { icon: Mic, title: "Texto ou áudio", text: "Recebe a mensagem, mostra a transcrição e identifica a intenção do paciente." },
  { icon: CalendarClock, title: "Horários reais da agenda", text: "Oferece opções calculadas pelo funcionamento, duração do serviço, bloqueios e consultas existentes." },
  { icon: CalendarCheck2, title: "Reserva após confirmação", text: "Só agenda depois que o paciente escolhe e confirma. Horário ocupado nunca é reservado duas vezes." },
  { icon: CircleSlash, title: "Remarca e cancela", text: "Encontra a consulta do paciente, respeita a antecedência mínima e atualiza a agenda na hora." },
  { icon: BellRing, title: "Lembretes automáticos", text: "Cada consulta gera um lembrete na fila, atualizado ou cancelado junto com ela." },
  { icon: ShieldAlert, title: "Sem diagnóstico", text: "Em sinais de urgência, orienta a procurar atendimento profissional e transfere para a equipe." },
];

function Landing() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);
  const cta = signedIn ? "/painel" as const : "/auth" as const;

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile: logo + Entrar on the first row, full-width WhatsApp button below. sm+: single row. */}
      <header className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-4 py-4 sm:flex sm:justify-between sm:px-6 sm:py-5">
        <Logo className="min-w-0 whitespace-nowrap" />
        <div className="contents sm:flex sm:shrink-0 sm:items-center sm:gap-2">
          <Button asChild variant="outline" className="col-span-2 row-start-2 w-full border-success/40 text-success hover:bg-success-soft hover:text-success sm:w-auto">
            <a href={whatsappChatLink()} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden /> Conversar no WhatsApp
            </a>
          </Button>
          <Button asChild variant={signedIn ? "default" : "outline"} className="col-start-2 row-start-1">
            <Link to={cta}>{signedIn ? "Abrir painel" : "Entrar"}</Link>
          </Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-20 lg:pt-16">
        <div>
          <Badge variant="demo">Experimente aqui, sem cadastro</Badge>
          <h1 className="mt-5 text-3xl font-extrabold leading-[1.1] text-foreground sm:text-5xl">
            Atendimento odontológico 24h que agenda sozinho.
          </h1>
          <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
            Atenda pacientes por texto ou áudio no WhatsApp oficial da clínica, consulte horários reais da agenda e confirme consultas automaticamente — enquanto sua equipe assume quando quiser.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild size="lg" className="h-12 w-full px-6 sm:w-auto">
              <Link to="/demonstracao">Testar demonstração <ArrowRight aria-hidden /></Link>
            </Button>
            <Button asChild size="lg" variant="success" className="h-12 w-full px-6 sm:w-auto">
              <a href={whatsappChatLink()} target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden /> Conversar no WhatsApp
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 w-full px-6 sm:w-auto"><Link to="/planos">Conhecer planos</Link></Button>
            <InstallAppButton className="h-12 w-full px-6 sm:w-auto" />
          </div>
          <p className="mt-4 inline-flex flex-wrap items-center gap-1.5 rounded-lg border bg-card px-3 py-2 text-sm text-foreground">
            <span className="font-semibold text-primary">Oferta de lançamento:</span>
            <span>planos a partir de <strong>R$ 69/mês</strong> (2 meses grátis no anual).</span>
            <Link to="/planos" className="font-semibold text-primary underline underline-offset-4">Ver planos</Link>
          </p>
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <Phone className="size-3.5 text-success" aria-hidden />
            <span>
              Fale com a equipe no WhatsApp{" "}
              <a
                href={whatsappChatLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-foreground underline-offset-4 hover:underline"
              >
                {WHATSAPP_DISPLAY}
              </a>
              . Esse número é para conversar com a equipe comercial.
            </span>
          </p>
          <p className="mt-2 text-sm text-muted-foreground">A demonstração completa não exige conta. Os dados são temporários. Para uso permanente, acesse <Link to={cta} className="underline">Entrar</Link>.</p>
        </div>

        <div id="demonstracao" className="relative scroll-mt-6 rounded-2xl border bg-card p-5 shadow-float" aria-label="Prévia da demonstração">
          <Badge variant="demo">Experiência interativa</Badge>
          <h2 className="mt-4 text-2xl font-bold">Sua clínica na demonstração</h2>
          <div className="mt-5 space-y-3">{[
            { icon: Settings, label: "Escolha o nome e a logo da sua clínica" },
            { icon: MessageCircle, label: "Veja o lado do paciente e da clínica ao mesmo tempo" },
            { icon: CalendarCheck2, label: "Teste agendamentos, remarcações e triagem com IA" },
            { icon: Users, label: "Acompanhe agenda e pacientes atualizarem na hora" },
          ].map(({ icon: Icon, label }) => <div key={label} className="flex items-center gap-3 rounded-xl border bg-background p-3 text-sm"><Icon className="size-5 shrink-0 text-primary" aria-hidden />{label}</div>)}</div>
          <Button asChild className="mt-5 w-full sm:w-auto"><Link to="/demonstracao">Abrir demonstração completa <ArrowRight aria-hidden /></Link></Button>
        </div>
      </section>

      <section className="border-y bg-card">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-2xl font-bold">O que o agente faz sem ajuda</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((c) => (
              <div key={c.title} className="rounded-xl border bg-background p-5">
                <c.icon className="size-5 text-primary" aria-hidden />
                <h3 className="mt-3 font-semibold">{c.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{c.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-2xl font-bold">Da demonstração à agenda da sua clínica</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          A demonstração acima é independente. Na contratação, cada clínica recebe uma agenda própria e começa sem consultas cadastradas.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border bg-card p-5"><p className="text-sm font-semibold text-primary">01 · Cadastro</p><h3 className="mt-2 font-semibold">Sua clínica, sua agenda</h3><p className="mt-2 text-sm text-muted-foreground">Cadastre a clínica e confirme o e-mail. A agenda começa vazia, separada das demais clínicas.</p></div>
          <div className="rounded-xl border bg-card p-5"><p className="text-sm font-semibold text-primary">02 · Aprovação</p><h3 className="mt-2 font-semibold">Liberação controlada</h3><p className="mt-2 text-sm text-muted-foreground">A equipe Agenda Sorriso analisa e aprova o acesso antes de liberar o serviço.</p></div>
          <div className="rounded-xl border bg-card p-5"><p className="text-sm font-semibold text-primary">03 · Configuração</p><h3 className="mt-2 font-semibold">Seu atendimento</h3><p className="mt-2 text-sm text-muted-foreground">Configure serviços, profissionais, horários e o número oficial de WhatsApp da clínica antes de ativar as automações.</p></div>
        </div>
        <p className="mt-6 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
          Quer conhecer a implantação e as integrações disponíveis? Fale com a equipe pelo WhatsApp{" "}
          <a
            href={whatsappChatLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-foreground underline-offset-4 hover:underline"
          >
            {WHATSAPP_DISPLAY}
          </a>
          . O atendimento automático depende da conexão do número oficial da clínica e da liberação das integrações.
        </p>
      </section>

      <footer className="border-t py-8 text-center text-sm text-muted-foreground">
        <p>Agenda Sorriso · Atendimento e agenda para clínicas odontológicas. A demonstração usa apenas dados fictícios.</p>
        <p className="mt-1.5">
          <Link to="/termos-de-uso" className="font-semibold text-foreground underline underline-offset-4 hover:text-primary">Termos de Uso</Link>
          {" · "}
          <Link to="/politica-de-privacidade" className="font-semibold text-foreground underline underline-offset-4 hover:text-primary">Política de Privacidade</Link>
          {" · "}
          <Link to="/exclusao-de-dados" className="font-semibold text-foreground underline underline-offset-4 hover:text-primary">Exclusão de dados</Link>
        </p>
        <p className="mt-1.5">
          WhatsApp da equipe:{" "}
          <a
            href={whatsappChatLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-foreground underline-offset-4 hover:underline"
          >
            {WHATSAPP_DISPLAY}
          </a>{" "}
          · atendimento comercial.
        </p>
      </footer>
    </div>
  );
}
