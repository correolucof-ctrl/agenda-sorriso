import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleDemoPolish, MAX_DEMO_AI_PER_IP_PER_HOUR, resetDemoPolishRateLimit } from "@/server/demo-polish.server";
import type { GeminiClientLike } from "@/server/ai.server";

function req(body: unknown, ip = "203.0.113.10") {
  return new Request("https://agenda.winp.com.br/api/public/demo/polish", {
    method: "POST",
    headers: { "Content-Type": "application/json", "cf-connecting-ip": ip },
    body: JSON.stringify(body),
  });
}

describe("Public demo Gemini polish endpoint", () => {
  beforeEach(() => {
    resetDemoPolishRateLimit();
  });

  it("rejeita payload inválido com 400 sem chamar o Gemini", async () => {
    const create = vi.fn();
    const res = await handleDemoPolish(req({ patientText: "" }), { client: { interactions: { create } } });
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("aplica limite estrito por IP por hora e cai para fallback silencioso", async () => {
    const create = vi.fn(async () => ({ output_text: "Olá! Posso agendar sua avaliação na Clínica Sorriso." }));
    const client: GeminiClientLike = { interactions: { create } };
    const payload = {
      patientText: "Oi, quero ver um dente",
      draft: "Olá! Bem-vindo à Clínica Sorriso.",
      facts: "Clínica: Clínica Sorriso\nServiços cadastrados: Avaliação (30 min)",
    };

    for (let i = 0; i < MAX_DEMO_AI_PER_IP_PER_HOUR; i++) {
      const res = await handleDemoPolish(req(payload), { client, now: 1_000_000 });
      expect(res.status).toBe(200);
      const data = await res.json() as { text: string | null; limited: boolean; remaining: number };
      expect(data.limited).toBe(false);
      expect(data.text).toContain("Clínica Sorriso");
      expect(data.remaining).toBe(MAX_DEMO_AI_PER_IP_PER_HOUR - i - 1);
    }

    const blocked = await handleDemoPolish(req(payload), { client, now: 1_000_000 });
    expect(blocked.status).toBe(200);
    const blockedData = await blocked.json() as { text: string | null; limited: boolean; remaining: number };
    expect(blockedData.limited).toBe(true);
    expect(blockedData.text).toBeNull();
    expect(blockedData.remaining).toBe(0);
    expect(create).toHaveBeenCalledTimes(MAX_DEMO_AI_PER_IP_PER_HOUR);
  });
});
