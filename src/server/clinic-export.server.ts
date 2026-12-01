import type { SupabaseClient } from "@supabase/supabase-js";

const TABLES = [
  ["clinic_registrations", "clinic_id"], ["commercial_access", "clinic_id"],
  ["business_hours", "id"], ["professionals", "id"], ["services", "id"],
  ["patients", "id"], ["appointments", "id"], ["schedule_blocks", "id"],
  ["conversations", "id"], ["messages", "id"], ["reminders", "id"],
] as const;
const PAGE_SIZE = 500;
const MAX_ROWS_PER_TABLE = 5000;

export async function buildClinicExport(db: SupabaseClient, userId: string) {
  const { data: clinic, error } = await db.from("clinics").select("*")
    .eq("owner_id", userId).eq("is_demo", false).maybeSingle();
  if (error || !clinic) throw new Error("Clínica real não encontrada para esta conta.");

  const tables: Record<string, unknown[]> = {};
  for (const [table, orderBy] of TABLES) {
    const rows: unknown[] = [];
    for (let offset = 0; offset <= MAX_ROWS_PER_TABLE; offset += PAGE_SIZE) {
      const { data, error: pageError } = await db.from(table).select("*")
        .eq("clinic_id", clinic.id).order(orderBy).range(offset, offset + PAGE_SIZE - 1);
      if (pageError || !data) throw new Error(`Não foi possível exportar ${table}.`);
      if (offset === MAX_ROWS_PER_TABLE && data.length) {
        throw new Error(`A exportação de ${table} excede o limite automático; solicite uma cópia completa ao suporte.`);
      }
      rows.push(...data);
      if (data.length < PAGE_SIZE) break;
    }
    tables[table] = rows;
  }
  return JSON.stringify({ format: "agenda-sorriso-clinic-export", version: 1, exported_at: new Date().toISOString(), clinic, tables });
}
