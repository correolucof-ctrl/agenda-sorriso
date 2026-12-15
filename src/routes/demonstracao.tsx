import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/app/Logo";
import { Button } from "@/components/ui/button";
import { ClinicDemoWorkspace } from "@/components/app/ClinicDemoWorkspace";

export const Route = createFileRoute("/demonstracao")({
  head: () => ({ meta: [
    { title: "Demonstração interativa | Agenda Sorriso" },
    { name: "description", content: "Configure uma clínica de demonstração e experimente a agenda e o atendimento no próprio site." },
  ] }),
  component: DemonstrationPage,
});

function DemonstrationPage() {
  return <div className="min-h-screen bg-background">
    <header className="border-b bg-card"><div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
      <Link to="/"><Logo /></Link>
      <Button asChild variant="outline" size="sm"><Link to="/"><ArrowLeft aria-hidden /> Voltar ao site</Link></Button>
    </div></header>
    <ClinicDemoWorkspace />
  </div>;
}
