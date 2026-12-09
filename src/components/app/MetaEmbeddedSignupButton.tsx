import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { completeClinicWhatsAppCoexistence } from "@/lib/platform-admin.functions";

type FacebookSdk = {
  init: (options: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }) => void;
  login: (callback: (response: { authResponse?: { code?: string } }) => void,
    options: { config_id: string; response_type: "code"; override_default_response_type: true;
      extras: { setup: Record<string, never>; featureType: string; sessionInfoVersion: string } }) => void;
};

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

let sdkPromise: Promise<FacebookSdk> | null = null;

function loadFacebookSdk(appId: string): Promise<FacebookSdk> {
  if (sdkPromise) return sdkPromise;
  const loading = new Promise<FacebookSdk>((resolve, reject) => {
    if (window.FB) return resolve(window.FB);
    window.fbAsyncInit = () => {
      const sdk = window.FB;
      if (!sdk) return reject(new Error("A Meta não carregou o cadastro integrado."));
      sdk.init({ appId, autoLogAppEvents: false, xfbml: false, version: "v27.0" });
      resolve(sdk);
    };
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/pt_BR/sdk.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => reject(new Error("Não foi possível carregar a Meta."));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    sdkPromise = null;
    throw error;
  });
  sdkPromise = loading;
  return loading;
}

type SignupSession = { type?: string; event?: string; data?: { waba_id?: string; phone_number_id?: string; error_message?: string } };

function isMetaOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && (url.hostname === "facebook.com" || url.hostname.endsWith(".facebook.com"));
  } catch { return false; }
}

export function MetaEmbeddedSignupButton({ clinicId, onConnected }: { clinicId: string; onConnected: () => Promise<void> }) {
  const complete = useServerFn(completeClinicWhatsAppCoexistence);
  const [busy, setBusy] = useState(false);
  const appId = import.meta.env["VITE_META_APP_ID"] as string | undefined;
  const configId = import.meta.env["VITE_META_EMBEDDED_SIGNUP_CONFIG_ID"] as string | undefined;
  const ready = !!appId && !!configId;

  async function start() {
    if (!ready || busy) return;
    setBusy(true);
    let code: string | undefined;
    let wabaId: string | undefined;
    let phoneId: string | undefined;
    let finished = false;
    let submitting = false;
    let timer: ReturnType<typeof setTimeout>;

    function stop(message?: string) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      setBusy(false);
      if (message) toast.error(message);
    }

    async function submitWhenReady() {
      if (!code || !wabaId || !phoneId || finished || submitting) return;
      submitting = true;
      try {
        const result = await complete({ data: { clinicId, code, wabaId, phoneId } });
        stop();
        toast.success(`Número ${result.displayPhone} conectado e mantido pausado para testes.`);
        await onConnected();
      } catch (error) {
        stop(error instanceof Error ? error.message : "Não foi possível concluir a conexão Meta.");
      }
    }

    function onMessage(event: MessageEvent) {
      if (!isMetaOrigin(event.origin)) return;
      let payload: SignupSession;
      try { payload = typeof event.data === "string" ? JSON.parse(event.data) as SignupSession : event.data as SignupSession; }
      catch { return; }
      if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (payload.event === "ERROR") return stop(payload.data?.error_message ?? "A Meta interrompeu a conexão.");
      if (payload.event === "CANCEL") return stop("Conexão cancelada na Meta.");
      if (payload.event !== "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") return;
      wabaId = payload.data?.waba_id;
      phoneId = payload.data?.phone_number_id;
      void submitWhenReady();
    }

    window.addEventListener("message", onMessage);
    // The clinic may need to confirm the connection in its WhatsApp Business app.
    // Keep the signup open for that human step; the short code deadline starts only
    // after Meta returns the one-time exchange code.
    timer = setTimeout(() => stop("O cadastro da Meta expirou. Tente novamente."), 15 * 60_000);
    try {
      const sdk = await loadFacebookSdk(appId);
      sdk.login((response) => {
        code = response.authResponse?.code;
        if (!code) return stop("A Meta não concluiu a autorização.");
        // The code lasts 30 seconds; fail promptly if Meta does not send asset IDs.
        clearTimeout(timer);
        timer = setTimeout(() => stop("A Meta não retornou os dados do número. Tente novamente."), 12_000);
        void submitWhenReady();
      }, {
        config_id: configId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
      });
    } catch (error) {
      stop(error instanceof Error ? error.message : "Não foi possível abrir a Meta.");
    }
  }

  return (
    <div className="mt-3 space-y-1">
      <Button type="button" variant="outline" disabled={!ready || busy} onClick={start}>
        {busy ? "Aguardando a Meta…" : "Conectar WhatsApp Business pela Meta"}
      </Button>
      {!ready ? <p className="text-xs text-muted-foreground">Cadastro integrado aguardando a configuração do aplicativo Meta.</p> : null}
      <p className="text-xs text-muted-foreground">A conexão usa o número atual da clínica. O envio automático continua pausado até a revisão.</p>
    </div>
  );
}
