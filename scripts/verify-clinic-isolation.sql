-- psql: run only against an isolated staging project with synthetic fixtures.
-- Required variables: owner_a, owner_b, clinic_a, clinic_b, admin_id.
-- Each approved clinic must contain at least one synthetic patient, appointment,
-- conversation and message. No clinical rows or identifiers are printed.
\set ON_ERROR_STOP on
begin read only;
select set_config('test.owner_a', :'owner_a', true) as owner_a,
       set_config('test.owner_b', :'owner_b', true) as owner_b,
       set_config('test.clinic_a', :'clinic_a', true) as clinic_a,
       set_config('test.clinic_b', :'clinic_b', true) as clinic_b,
       set_config('test.admin_id', :'admin_id', true) as admin_id \gset
set local role authenticated;

do $$
declare
  tbl text;
  clinic_a uuid := current_setting('test.clinic_a')::uuid;
  clinic_b uuid := current_setting('test.clinic_b')::uuid;
  own_visible boolean;
  other_visible boolean;
  protected boolean;
begin
  if clinic_a = clinic_b or current_setting('test.owner_a') = current_setting('test.owner_b') then
    raise exception 'Use duas clínicas e dois proprietários distintos';
  end if;
  foreach tbl in array array['patients','appointments','conversations','messages'] loop
    select c.relrowsecurity into protected from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=tbl and c.relkind='r';
    if protected is distinct from true then raise exception 'RLS ausente em %', tbl; end if;
    perform set_config('request.jwt.claim.sub', current_setting('test.owner_a'), true);
    if not public.is_clinic_owner(clinic_a) or public.is_clinic_owner(clinic_b) then
      raise exception 'Permissão da clínica A incorreta'; end if;
    execute format('select exists(select 1 from public.%I where clinic_id=$1), exists(select 1 from public.%I where clinic_id=$2)',tbl,tbl)
      into own_visible,other_visible using clinic_a,clinic_b;
    if not own_visible then raise exception 'Falta registro sintético visível da clínica A em %',tbl; end if;
    if other_visible then raise exception 'Clínica A consegue ler clínica B em %',tbl; end if;
    perform set_config('request.jwt.claim.sub', current_setting('test.owner_b'), true);
    if not public.is_clinic_owner(clinic_b) or public.is_clinic_owner(clinic_a) then
      raise exception 'Permissão da clínica B incorreta'; end if;
    execute format('select exists(select 1 from public.%I where clinic_id=$1), exists(select 1 from public.%I where clinic_id=$2)',tbl,tbl)
      into own_visible,other_visible using clinic_b,clinic_a;
    if not own_visible then raise exception 'Falta registro sintético visível da clínica B em %',tbl; end if;
    if other_visible then raise exception 'Clínica B consegue ler clínica A em %',tbl; end if;
    perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), true);
    if not public.is_platform_admin() then raise exception 'Conta administrativa inválida'; end if;
    execute format('select exists(select 1 from public.%I where clinic_id in ($1,$2))',tbl)
      into other_visible using clinic_a,clinic_b;
    if other_visible then raise exception 'Administrador consegue ler dados clínicos em %',tbl; end if;
  end loop;
end $$;
rollback;
