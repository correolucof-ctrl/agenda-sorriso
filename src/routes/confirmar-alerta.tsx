import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/confirmar-alerta")({ component: ConfirmAlert });
function ConfirmAlert() {
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<"ready" | "busy" | "ok" | "error" | "unavailable">("ready");
  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
      setToken(value);
      window.history.replaceState(null, "", window.location.pathname);
    } else setStatus("error");
  }, []);
  async function confirm() {
    if (!token) return;
    setStatus("busy");
    try {
      const result = await (supabase as unknown as SupabaseClient).rpc("ack_clinical_notification", { p_token: token });
      if (result.error) {
        setStatus("unavailable");
        return;
      }
      setStatus(result.data === true ? "ok" : "error");
      setToken(null);
    } catch { setStatus("unavailable"); }
  }
  return <main className="mx-auto max-w-md space-y-4 px-6 py-16">
    <h1 className="text-2xl font-semibold">Confirmar recebimento</h1>
    {status === "ok" ? <p role="status">Recebimento confirmado.</p> : status === "error" ? <p role="alert">Link inválido ou expirado. Consulte o painel da clínica.</p>
      : status === "unavailable" ? <>
        <p role="alert">Não foi possível registrar o recebimento. Avise a equipe da clínica diretamente.</p>
        <Button onClick={confirm}>Tentar novamente</Button>
      </> : <><p>Confirme que recebeu o alerta. Consulte o painel da clínica para assumir o atendimento.</p>
        <Button disabled={!token || status === "busy"} onClick={confirm}>Confirmar recebimento</Button></>}
    <p><Link to="/" className="text-primary underline">Voltar ao site</Link></p>
  </main>;
}
