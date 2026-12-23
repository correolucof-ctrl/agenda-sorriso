// Rate-limited public Gemini wording endpoint for /demonstracao (zero DB writes, strict free-tier cap).
import { z } from "zod";
import { polishReply, type GeminiClientLike } from "./ai.server";

export const MAX_DEMO_AI_PER_IP_PER_HOUR = 10;
const MAX_GLOBAL_PER_HOUR = 60;
const WINDOW_MS = 60 * 60_000;

const bodySchema = z.object({
  patientText: z.string().trim().min(1).max(500),
  draft: z.string().trim().min(1).max(900),
  facts: z.string().trim().min(1).max(1200),
});

const ipHits = new Map<string, number[]>();
let globalHits: number[] = [];

function prune(list: number[], now: number): number[] {
  return list.filter((ts) => now - ts < WINDOW_MS);
}

export function resetDemoPolishRateLimit() {
  ipHits.clear();
  globalHits = [];
}

function clientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || "unknown";
}

export async function handleDemoPolish(
  request: Request,
  deps?: { client?: GeminiClientLike; now?: number },
): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  let parsed: z.infer<typeof bodySchema>;
  try {
    const json = await request.json();
    const check = bodySchema.safeParse(json);
    if (!check.success) return Response.json({ text: null, error: "invalid_payload" }, { status: 400, headers });
    parsed = check.data;
  } catch {
    return Response.json({ text: null, error: "invalid_json" }, { status: 400, headers });
  }

  const now = deps?.now ?? Date.now();
  globalHits = prune(globalHits, now);
  const ip = clientIp(request);
  const hits = prune(ipHits.get(ip) ?? [], now);

  if (hits.length >= MAX_DEMO_AI_PER_IP_PER_HOUR || globalHits.length >= MAX_GLOBAL_PER_HOUR) {
    ipHits.set(ip, hits);
    return Response.json({ text: null, limited: true, remaining: 0 }, { status: 200, headers });
  }

  hits.push(now);
  globalHits.push(now);
  ipHits.set(ip, hits);
  if (ipHits.size > 500) {
    for (const [key, list] of ipHits) {
      if (!prune(list, now).length) ipHits.delete(key);
    }
  }

  const text = await polishReply(parsed, deps?.client);
  return Response.json(
    { text, limited: false, remaining: Math.max(0, MAX_DEMO_AI_PER_IP_PER_HOUR - hits.length) },
    { status: 200, headers },
  );
}
