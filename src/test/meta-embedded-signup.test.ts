import { describe, expect, it, vi } from "vitest";
import { exchangeCoexistenceCode } from "@/server/meta-embedded-signup.server";

const input = { code: "one-use-code", wabaId: "12345678", phoneId: "87654321", appId: "12345", appSecret: "test-secret" };

function graph(phone: { id: string; display_phone_number: string; is_on_biz_app: boolean; platform_type: string }) {
  return vi.fn(async (url: string | URL | Request) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/oauth/access_token")) return Response.json({ access_token: "test-token" });
    if (path.endsWith("/12345678/phone_numbers")) {
      return Response.json({ data: [{ id: "87654321", display_phone_number: "+55 11 90000-0000" }] });
    }
    if (path.endsWith("/87654321")) return Response.json(phone);
    return new Response("Unexpected Graph call", { status: 404 });
  }) as typeof fetch;
}

describe("cadastro integrado Meta com coexistência", () => {
  it("exige que o número pertença à WABA e continue no WhatsApp Business", async () => {
    const request = graph({ id: input.phoneId, display_phone_number: "+55 11 90000-0000", is_on_biz_app: true, platform_type: "CLOUD_API" });
    await expect(exchangeCoexistenceCode(input, request)).resolves.toEqual({ token: "test-token", displayPhone: "+55 11 90000-0000" });
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("recusa um número que não esteja em coexistência", async () => {
    const request = graph({ id: input.phoneId, display_phone_number: "+55 11 90000-0000", is_on_biz_app: false, platform_type: "CLOUD_API" });
    await expect(exchangeCoexistenceCode(input, request)).rejects.toThrow("não confirmou a coexistência");
  });
});
