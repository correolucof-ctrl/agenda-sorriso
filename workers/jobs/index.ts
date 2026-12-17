interface Env {
  JOBS_CRON_SECRET: string;
  AGENDA_SORRISO_BASE_URL: string;
  AGENDA: { fetch(request: Request): Promise<Response> };
}

export default {
  async scheduled(controller: { cron: string }, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    ctx.waitUntil((async () => {
      if (!env.JOBS_CRON_SECRET?.trim()) throw new Error("Agendador sem credencial");
      if (!["* * * * *", "*/5 * * * *"].includes(controller.cron)) throw new Error("Cron desconhecido");
      const clinical = controller.cron === "* * * * *";
      const target = new URL(clinical ? "/api/internal/clinical/run" : "/api/internal/jobs/run", env.AGENDA_SORRISO_BASE_URL);
      if (target.origin !== "https://agenda-sorriso.correo-lucof-708.workers.dev" || target.username || target.password) {
        throw new Error("Destino do agendador inválido");
      }
      const response = await env.AGENDA.fetch(new Request(target, {
        method: "POST", redirect: "manual", headers: { Authorization: `Bearer ${env.JOBS_CRON_SECRET}` },
      }));
      if (!response.ok) throw new Error(`Processamento agendado falhou (${response.status})`);
      if (clinical) {
        const report = await response.json() as { configured?: boolean; failed?: number };
        if (report?.configured !== true || report.failed !== 0) throw new Error("Falha na fila clínica");
      }
    })());
  },
};
