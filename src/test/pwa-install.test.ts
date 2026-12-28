import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { detectInstallPlatform } from "@/components/app/InstallAppButton";

describe("PWA instalável (iOS, Android e Desktop)", () => {
  it("detecta corretamente iOS, Android e Desktop", () => {
    expect(detectInstallPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
    expect(detectInstallPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(detectInstallPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 9)")).toBe("android");
    expect(detectInstallPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
  });

  it("possui manifest.webmanifest, service worker e ícones PNG válidos", () => {
    const pub = resolve(process.cwd(), "public");
    const manifest = JSON.parse(readFileSync(resolve(pub, "manifest.webmanifest"), "utf8")) as {
      name: string;
      display: string;
      start_url: string;
      icons: Array<{ src: string; sizes: string; type: string }>;
    };
    expect(manifest.name).toBe("Agenda Sorriso");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/painel");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(pub, icon.src.replace(/^\//, "")))).toBe(true);
    }
    expect(existsSync(resolve(pub, "apple-touch-icon.png"))).toBe(true);
    expect(existsSync(resolve(pub, "sw.js"))).toBe(true);
  });
});
