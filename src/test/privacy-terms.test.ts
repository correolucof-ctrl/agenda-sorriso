import { describe, expect, it, vi } from "vitest";
import { requireAcceptedTerms } from "@/lib/privacy.functions";

describe("aceite exigido na contratação", () => {
  it("permite contratar somente quando a versão vigente foi aceita", async () => {
    const rpc = vi.fn(async () => ({ data: { version: "v1", accepted: true }, error: null }));
    await expect(requireAcceptedTerms({ rpc } as never)).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("my_commercial_terms");
  });
  it("bloqueia sem versão aprovada, sem aceite ou quando o banco falha", async () => {
    for (const result of [
      { data: null, error: null },
      { data: { version: "v2", accepted: false }, error: null },
      { data: null, error: new Error("offline") },
    ]) {
      await expect(requireAcceptedTerms({ rpc: async () => result } as never)).rejects.toThrow("termos comerciais vigentes");
    }
  });
});
