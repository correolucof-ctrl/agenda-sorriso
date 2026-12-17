import { afterEach, describe, expect, it, vi } from "vitest";
import jobs from "../../workers/jobs/index";

const base = "https://agenda-sorriso.correo-lucof-708.workers.dev";
const request = vi.fn();
async function run(cron = "* * * * *", url = base, secret = "synthetic") {
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Chamada externa inesperada"); }));
  let task: Promise<unknown> | undefined;
  await jobs.scheduled({ cron }, { JOBS_CRON_SECRET: secret, AGENDA_SORRISO_BASE_URL: url, AGENDA: { fetch: request } },
    { waitUntil(promise) { task = promise; } });
  if (!task) throw new Error("Tarefa ausente");
  return task;
}
afterEach(() => { vi.unstubAllGlobals(); request.mockReset(); });

describe("Agendador de plantão", () => {
  it.each([["* * * * *", "clinical"], ["*/5 * * * *", "jobs"]])("direciona %s", async (cron, route) => {
    request.mockResolvedValue(Response.json(route === "clinical" ? { configured: true, failed: 0 } : { ok: true }));
    await run(cron);
    expect(request).toHaveBeenCalledTimes(1);
    const sent = request.mock.calls[0]![0] as Request;
    expect(sent.url).toBe(base + "/api/internal/" + route + "/run");
    expect(sent.method).toBe("POST");
    expect(sent.redirect).toBe("manual");
    expect(sent.headers.get("Authorization")).toBe("Bearer synthetic");
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([["* * * * *", base, ""], ["* * * * *", base + ":8443", "test"], ["invalid", base, "test"]])
    ("bloqueia configuração inválida %s %s", async (cron, url, secret) => {
      await expect(run(cron, url, secret)).rejects.toThrow();
      expect(request).not.toHaveBeenCalled();
    });
  it.each([302, 401, 503])("propaga HTTP %i", async status => {
    request.mockResolvedValue(new Response(null, { status }));
    await expect(run()).rejects.toThrow(String(status));
  });
  it.each([{ configured: false, failed: 0 }, { configured: true, failed: 1 }, {}])
    ("detecta falha mesmo com HTTP 200", async report => {
      request.mockResolvedValue(Response.json(report));
      await expect(run()).rejects.toThrow("fila clínica");
    });
});
