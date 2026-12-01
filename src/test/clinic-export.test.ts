import { describe, expect, it } from "vitest";
import { buildClinicExport } from "@/server/clinic-export.server";

describe("exportação dos dados da clínica", () => {
  it("limita todas as consultas à clínica do usuário autenticado", async () => {
    const clinicId = "11111111-1111-4111-8111-111111111111";
    const filters: Array<{ table: string; column: string; value: string }> = [];
    const db = { from(table: string) {
      return { select() { return {
        eq(column: string, value: string) {
          filters.push({ table, column, value });
          if (table === "clinics") return { eq(otherColumn: string, otherValue: boolean) {
            expect(otherColumn).toBe("is_demo");
            expect(otherValue).toBe(false);
            return { maybeSingle: async () => ({ data: { id: clinicId, name: "Clínica A" }, error: null }) };
          } };
          return { order() { return { range: async () => ({ data: [], error: null }) }; } };
        },
      }; } };
    } };
    const result = JSON.parse(await buildClinicExport(db as never, "owner-A"));
    expect(result.clinic.id).toBe(clinicId);
    expect(filters[0]).toEqual({ table: "clinics", column: "owner_id", value: "owner-A" });
    expect(filters.slice(1).length).toBeGreaterThan(5);
    expect(filters.slice(1).every((f) => f.column === "clinic_id" && f.value === clinicId)).toBe(true);
    expect(result.tables).not.toHaveProperty("google_calendar_connections");
  });

  it("nega exportação se a conta não for dona de clínica real", async () => {
    const db = { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }) };
    await expect(buildClinicExport(db as never, "intruso")).rejects.toThrow("Clínica real não encontrada");
  });
});
