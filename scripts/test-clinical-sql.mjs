// Isolated PostgreSQL checks. Requires @electric-sql/pglite installed separately.
// Set PGLITE_MODULE to its absolute module path when installed outside the project.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const moduleName = process.env.PGLITE_MODULE;
const { PGlite } = await import(moduleName ? pathToFileURL(moduleName).href : "@electric-sql/pglite");
const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function auth.role() returns text language sql stable as $$
      select nullif(current_setting('test.role',true),'') $$;
    create table public.clinics(id uuid primary key,owner_id uuid not null);
    create table public.conversations(id uuid primary key,clinic_id uuid references public.clinics,channel text);
    create table public.messages(id uuid primary key,clinic_id uuid references public.clinics,
      conversation_id uuid references public.conversations,sender text);
    create function public.is_clinic_owner(cid uuid) returns boolean language sql stable as $$
      select exists(select 1 from public.clinics where id=cid and owner_id=auth.uid()) $$;
  `);
  const migration = await readFile(new URL("../standalone/0013_clinical_on_call.sql", import.meta.url), "utf8");
  const rollback = await readFile(new URL("../standalone/0013_clinical_on_call_rollback.sql", import.meta.url), "utf8");
  await db.exec(migration);
  await db.exec(rollback);
  assert.equal((await db.query("select to_regclass('public.clinical_alerts') as rel")).rows[0].rel, null);
  await db.exec(migration);
  const clinic = "10000000-0000-4000-8000-000000000001", owner = "20000000-0000-4000-8000-000000000001";
  const conversation = "30000000-0000-4000-8000-000000000001", message = "40000000-0000-4000-8000-000000000001";
  await db.query("insert into clinics values($1,$2)", [clinic, owner]);
  await db.query("insert into conversations values($1,$2,'whatsapp')", [conversation, clinic]);
  await db.query("insert into messages values($1,$2,$3,'patient')", [message, clinic, conversation]);
  await db.query("select set_config('test.uid',$1,false),set_config('test.role','authenticated',false)", [owner]);
  const config = { primaryName: "Principal", primaryPhone: "+5562999990001", primaryEmail: "a@example.com",
    secondaryName: "Secundário", secondaryPhone: "+5562999990002", secondaryEmail: "b@example.com",
    professionalName: "Profissional", professionalRegistration: "CRO-GO", generalGuidance: "Procure avaliação odontológica.", approved: true };
  await db.query("select save_my_on_call($1::jsonb)", [JSON.stringify(config)]);
  await assert.rejects(() => db.query("select save_my_on_call($1::jsonb)", [JSON.stringify({ ...config, secondaryEmail: config.primaryEmail })]));
  await assert.rejects(() => db.query("select record_clinical_alert($1,$2,'urgent')", [conversation, message]));
  await db.query("select set_config('test.uid','',false),set_config('test.role','service_role',false)");
  const alert = (await db.query("select record_clinical_alert($1,$2,'emergency') as id", [conversation, message])).rows[0].id;
  assert.equal((await db.query("select record_clinical_alert($1,$2,'emergency') as id", [conversation, message])).rows[0].id, alert);
  const first = (await db.query("select * from claim_clinical_notifications(10)")).rows;
  assert.equal(first.length, 1); assert.equal(first[0].recipient_email, "a@example.com");
  assert.equal((await db.query("select * from claim_clinical_notifications(10)")).rows.length, 0);
  await db.query("select finish_clinical_notification($1,false)", [first[0].id]);
  assert.equal((await db.query("select * from claim_clinical_notifications(10)")).rows.length, 0);
  await db.query("update clinical_notifications set next_attempt_at=now()-interval '1 second' where id=$1", [first[0].id]);
  const retry = (await db.query("select * from claim_clinical_notifications(10)")).rows;
  assert.deepEqual(retry.map(row => row.id), [first[0].id]);
  await db.query("select finish_clinical_notification($1,true)", [first[0].id]);
  await db.query("update clinical_alerts set created_at=now()-interval '3 minutes' where id=$1", [alert]);
  const second = (await db.query("select * from claim_clinical_notifications(10)")).rows;
  assert.equal(second.length, 1); assert.equal(second[0].recipient_email, "b@example.com");
  await db.query("select finish_clinical_notification($1,true)", [second[0].id]);
  assert.equal((await db.query("select ack_clinical_notification($1) as ok", [second[0].acknowledgment_token])).rows[0].ok, true);
  await db.query("select set_config('test.uid',$1,false),set_config('test.role','authenticated',false)", [owner]);
  assert.ok((await db.query("select * from my_clinical_alerts()")).rows[0].acknowledged_at);
  await db.query("select set_config('test.uid','20000000-0000-4000-8000-000000000002',false)");
  assert.equal((await db.query("select * from my_clinical_alerts()")).rows.length, 0);
  await assert.rejects(() => db.query("select ack_clinical_alert($1)", [alert]));
  const privileges = (await db.query("select has_function_privilege('anon','public.record_clinical_alert(uuid,uuid,text)','execute') as allowed")).rows[0];
  assert.equal(privileges.allowed, false);
  await assert.rejects(() => db.exec(rollback), /Existem registros/);
  await db.exec("rollback");
  assert.equal((await db.query("select count(*)::int as n from clinical_notifications")).rows[0].n, 2);
  console.log("SQL: reenvio e reversão com proteção dos dados validados.");
  console.log("SQL: configuração, isolamento, fila, escalonamento e confirmação validados.");
} finally { await db.close(); }
