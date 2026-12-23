import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/app/Logo";
import { Button } from "@/components/ui/button";
import { SELLER } from "@/lib/seller";
import { WHATSAPP_DISPLAY, whatsappChatLink } from "@/lib/clinic-contact";

export const Route = createFileRoute("/termos-de-uso")({
  head: () => ({
    meta: [
      { title: "Termos de Uso e Contratação | Agenda Sorriso" },
      { name: "description", content: "Condições de uso, planos, suporte, cancelamento e tratamento de dados do Agenda Sorriso." },
      { property: "og:title", content: "Termos de Uso e Contratação | Agenda Sorriso" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: TermsOfUsePage,
});

function TermsOfUsePage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-5">
        <Link to="/" aria-label="Agenda Sorriso, página inicial"><Logo /></Link>
        <Button asChild variant="outline"><Link to="/"><ArrowLeft aria-hidden /> Voltar ao início</Link></Button>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-8 text-foreground">
        <p className="text-sm font-semibold text-primary">Agenda Sorriso · Versão v1.0</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Termos de Uso e Contratação</h1>
        <p className="mt-3 text-sm text-muted-foreground">Última atualização: 23 de dezembro de 2026.</p>

        <section className="mt-8 space-y-3" aria-labelledby="fornecedor">
          <h2 id="fornecedor" className="text-xl font-bold">1. Fornecedor e escopo do serviço</h2>
          <p className="leading-7">
            A plataforma <strong>Agenda Sorriso</strong> é operada por {SELLER.legalName}, CNPJ {SELLER.cnpj}, com endereço comercial em {SELLER.address}.
          </p>
          <p className="leading-7">
            O Agenda Sorriso fornece software por assinatura (SaaS) de gestão de agenda e atendimento automatizado para clínicas odontológicas. A demonstração pública em <code>/demonstracao</code> utiliza dados fictícios temporários na memória do navegador e não grava informações no banco. O serviço real inicia com agenda vazia, isolada por clínica, mediante confirmação de e-mail e aprovação administrativa.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="responsabilidades">
          <h2 id="responsabilidades" className="text-xl font-bold">2. Responsabilidades da clínica</h2>
          <p className="leading-7">
            A clínica é responsável pela veracidade de seus dados cadastrais, pela configuração de profissionais, serviços, horários e regras de atendimento, bem como pelo controle de sua conta e de seu número oficial de WhatsApp Business.
          </p>
          <p className="leading-7">
            O Agenda Sorriso é uma ferramenta de organização de agenda e atendimento inicial: <strong>não realiza diagnóstico, prescrição ou orientação odontológica</strong>. Situações de dor intensa, urgência ou emergência devem ser assumidas pela equipe humana ou encaminhadas a serviço presencial de urgência.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="planos">
          <h2 id="planos" className="text-xl font-bold">3. Planos, créditos e cobrança</h2>
          <p className="leading-7">
            A contratação ocorre nos planos divulgados em <Link to="/planos" className="text-primary underline underline-offset-4">/planos</Link>, com condição promocional de lançamento sobre a tabela regular:
          </p>
          <ul className="list-disc space-y-1.5 pl-6 leading-7">
            <li><strong>Essencial:</strong> R$ 69/mês ou R$ 690/ano (tabela regular R$ 97/mês ou R$ 970/ano) — 300 créditos mensais.</li>
            <li><strong>Crescimento:</strong> R$ 129/mês ou R$ 1.290/ano (tabela regular R$ 197/mês ou R$ 1.970/ano) — 800 créditos mensais.</li>
            <li><strong>Profissional:</strong> R$ 249/mês ou R$ 2.490/ano (tabela regular R$ 347/mês ou R$ 3.470/ano) — 2.000 créditos mensais.</li>
          </ul>
          <p className="leading-7">
            O consumo previsto é de 1 crédito por mensagem processada no WhatsApp oficial e 10 créditos por transcrição de áudio, além do crédito da mensagem. A franquia mensal renova a cada ciclo e não acumula. Assinantes ativos podem adquirir pacotes avulsos de créditos extras (100 créditos por R$ 29, 500 por R$ 99 ou 1.000 por R$ 169), que permanecem disponíveis enquanto a assinatura estiver ativa.
          </p>
          <p className="leading-7">
            Os pagamentos são processados pela <strong>Stripe</strong>. Eventuais custos de mensagens ativas cobrados diretamente pela Meta (WhatsApp Business Platform) fora da janela gratuita de atendimento são de responsabilidade da própria clínica em sua conta Meta.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="cancelamento">
          <h2 id="cancelamento" className="text-xl font-bold">4. Cancelamento, arrependimento e reembolso</h2>
          <p className="leading-7">
            A clínica pode cancelar a renovação da assinatura a qualquer momento pelo <strong>Portal de cobrança</strong> em <em>Configurações → Conta e contratação</em> ou pelos canais de suporte. Cancelada a renovação, o acesso pago permanece ativo até o término do período já quitado.
          </p>
          <p className="leading-7">
            Na primeira contratação, a clínica conta com <strong>reembolso integral em até 7 (sete) dias corridos</strong> a contar da confirmação do pagamento, mediante solicitação pelos canais de suporte. Após o prazo de 7 dias, não há reembolso proporcional de períodos parciais já cobrados, ressalvadas hipóteses legais ou falha comprovada de disponibilidade do serviço.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="retencao">
          <h2 id="retencao" className="text-xl font-bold">5. Suspensão, exportação e retenção de dados</h2>
          <p className="leading-7">
            O acesso pode ser suspenso em caso de inadimplência, violação destes termos ou risco de segurança. Após o encerramento ou suspensão da assinatura, os dados da clínica permanecem disponíveis para <strong>exportação pelo próprio painel por 30 (trinta) dias corridos</strong>. Decorrido esse prazo sem renovação, os dados operacionais poderão ser excluídos definitivamente, ressalvadas obrigações legais, fiscais ou de defesa de direitos.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="privacidade">
          <h2 id="privacidade" className="text-xl font-bold">6. Proteção de dados (LGPD) e integrações</h2>
          <p className="leading-7">
            Em relação aos dados de pacientes, a clínica atua como <strong>Controladora</strong> e o Agenda Sorriso como <strong>Operador</strong>, tratando os dados estritamente conforme as configurações e instruções da clínica. Consulte a <Link to="/politica-de-privacidade" className="text-primary underline underline-offset-4">Política de Privacidade</Link> e as <Link to="/exclusao-de-dados" className="text-primary underline underline-offset-4">instruções de exclusão de dados</Link>.
          </p>
          <p className="leading-7">
            Integrações com terceiros (Meta/WhatsApp Business, Google Agenda, Google Gemini, OpenAI e Stripe) dependem da ativação pela clínica e da disponibilidade técnica de cada provedor.
          </p>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="suporte">
          <h2 id="suporte" className="text-xl font-bold">7. Suporte e atendimento</h2>
          <p className="leading-7">
            O suporte técnico e comercial funciona de <strong>segunda a sexta-feira, das 9h às 18h (horário de Brasília)</strong>, com prazo de resposta de até <strong>1 (um) dia útil</strong>, pelos canais:
          </p>
          <ul className="list-disc space-y-1.5 pl-6 leading-7">
            <li>E-mail: <a className="break-all text-primary underline underline-offset-4" href={`mailto:${SELLER.privacyEmail}`}>{SELLER.privacyEmail}</a></li>
            <li>WhatsApp comercial: <a className="text-primary underline underline-offset-4" href={whatsappChatLink()} target="_blank" rel="noopener noreferrer">{WHATSAPP_DISPLAY}</a></li>
          </ul>
        </section>

        <section className="mt-10 space-y-3" aria-labelledby="reajuste">
          <h2 id="reajuste" className="text-xl font-bold">8. Reajuste e alterações destes termos</h2>
          <p className="leading-7">
            Os valores das assinaturas podem ser reajustados anualmente pela variação acumulada do <strong>IPCA</strong> (IBGE), ou ajustados mediante comunicação prévia. Qualquer alteração relevante de preço ou destes Termos será comunicada com <strong>aviso prévio mínimo de 30 (trinta) dias</strong> por e-mail ou aviso no painel, exigindo novo aceite quando aplicável.
          </p>
        </section>
      </main>
    </div>
  );
}
