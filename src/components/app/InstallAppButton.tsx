import { useEffect, useState } from "react";
import { Download, Share, PlusSquare, MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function detectInstallPlatform(userAgent: string, maxTouchPoints = 0): "ios" | "android" | "desktop" {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (ua.includes("macintosh") && maxTouchPoints > 1)) {
    return "ios";
  }
  if (/android/.test(ua)) {
    return "android";
  }
  return "desktop";
}

export function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)")?.matches === true
  );
}

export function InstallAppButton({
  variant = "outline",
  className,
}: {
  variant?: "outline" | "sidebar" | "compact";
  className?: string;
}) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop">("desktop");

  useEffect(() => {
    setInstalled(isRunningStandalone());
    setPlatform(detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints));

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setHelpOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (installed) return null;

  async function handleClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setHelpOpen(true);
  }

  return (
    <>
      {variant === "compact" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleClick()}
          className={className}
          aria-label="Instalar aplicativo Agenda Sorriso"
        >
          <Download className="size-3.5" aria-hidden />
          <span className="hidden xs:inline sm:inline">App</span>
        </Button>
      ) : (
        <Button
          type="button"
          variant={variant === "sidebar" ? "sidebar" : "outline"}
          size={variant === "sidebar" ? "sm" : "default"}
          onClick={() => void handleClick()}
          className={className}
        >
          <Download aria-hidden /> Instalar app
        </Button>
      )}

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MonitorSmartphone className="size-5 text-primary" aria-hidden />
              Instalar o Agenda Sorriso
            </DialogTitle>
            <DialogDescription>
              Adicione o ícone do Agenda Sorriso na tela inicial para abrir em tela cheia como aplicativo no celular ou computador.
            </DialogDescription>
          </DialogHeader>

          {platform === "ios" ? (
            <ol className="space-y-3 text-sm text-foreground">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">1</span>
                <span>
                  Abra este site no <strong>Safari</strong> e toque no botão <Share className="mx-0.5 inline size-4 align-text-bottom" aria-hidden /> <strong>Compartilhar</strong> na barra inferior.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">2</span>
                <span>
                  Role e toque em <PlusSquare className="mx-0.5 inline size-4 align-text-bottom" aria-hidden /> <strong>Adicionar à Tela de Início</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">3</span>
                <span>
                  Toque em <strong>Adicionar</strong> no canto superior direito.
                </span>
              </li>
            </ol>
          ) : platform === "android" ? (
            <ol className="space-y-3 text-sm text-foreground">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">1</span>
                <span>
                  No <strong>Chrome</strong>, toque no menu <strong>⋮</strong> (três pontos) no canto superior direito.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">2</span>
                <span>
                  Toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong> e confirme.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3 text-sm text-foreground">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">1</span>
                <span>
                  No <strong>Chrome</strong> ou <strong>Edge</strong>, clique no ícone de instalação (computador com seta) no lado direito da barra de endereço.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">2</span>
                <span>
                  Clique em <strong>Instalar</strong> para criar o ícone do Agenda Sorriso na área de trabalho e no menu Iniciar.
                </span>
              </li>
            </ol>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
