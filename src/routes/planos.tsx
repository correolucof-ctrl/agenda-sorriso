import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, MessageCircle } from "lucide-react";
import { PlanCatalog } from "@/components/app/PlanCatalog";
import { Logo } from "@/components/app/Logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SellerDetails } from "@/components/app/SellerDetails";
import { whatsappChatLink } from "@/lib/clinic-contact";

export const Route = createFileRoute("/planos")({
  head: () => ({ meta: [
    { title: "Planos mensais, anuais e créditos | Agenda Sorriso" },
    { name: "description", content: "Planos promocionais do Agenda Sorriso a partir de R$ 69 por mês, assinatura anual com dois meses grátis e pacotes avulsos de créditos." },
    { property: "og:title", content: "Planos e créditos | Agenda Sorriso" },
    { property: "og:description", content: "Compare planos mensais e anuais com valores promocionais de lançamento para clínicas odontológicas." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PlansPage,
});

function PlansPage() {
  return <div className="min-h-dvh bg-background">
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5"><Logo /><Button asChild variant="outline"><Link to="/"><ArrowLeft aria-hidden /> Voltar</Link></Button></header>
    <main className="mx-auto max-w-6xl px-4 pb-12 pt-4 sm:px-6 sm:pt-6">
      <Badge variant="demo">Oferta promocional de lançamento</Badge>
      <h1 className="mt-4 text-3xl font-bold">Agenda Sorriso</h1>
      <p className="mb-8 mt-3 max-w-2xl text-muted-foreground">Assinaturas mensais e anuais com valores promocionais de lançamento para atendimento 24h no WhatsApp e agenda odontológica.</p>
      <PlanCatalog />
      <div className="mt-8 flex flex-col gap-3 border-t pt-6 sm:flex-row sm:flex-wrap">
        <Button asChild className="w-full sm:w-auto"><Link to="/demonstracao">Testar a demonstração <ArrowRight aria-hidden /></Link></Button>
        <Button asChild variant="success" className="w-full sm:w-auto">
          <a href={whatsappChatLink()} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden /> Tirar dúvidas no WhatsApp
          </a>
        </Button>
      </div>
      <div className="mt-8"><SellerDetails /></div>
    </main>
  </div>;
}
