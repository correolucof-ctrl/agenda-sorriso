-- Run with psql against a disposable Supabase staging project using existing test IDs.
-- Required psql variables: owner_a, owner_b, clinic_a, clinic_b, admin_id.
-- Read-only. No patient rows are printed. Both clinics must be approved and have a fictitious patient.
\set ON_ERROR_STOP on
begin read only;
select set_config('test.owner_a', :'owner_a', true), set_config('test.owner_b', :'owner_b', true),
       set_config('test.clinic_a', :'clinic_a', true), set_config('test.clinic_b', :'clinic_b', true),
       set_config('test.admin_id', :'admin_id', true);
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.owner_a'), true);
do $$ begin
  if current_setting('test.clinic_a') = current_setting('test.clinic_b') or current_setting('test.owner_a') = current_setting('test.owner_b') then
    raise exception 'Use duas clínicas e dois proprietários distintos'; end if;
  if not public.is_clinic_owner(current_setting('test.clinic_a')::uuid) or public.is_clinic_owner(current_setting('test.clinic_b')::uuid) then
    raise exception 'Permissão da clínica A incorreta'; end if;
  if not exists(select 1 from public.patients where clinic_id=current_setting('test.clinic_a')::uuid) then
    raise exception 'Falta paciente fictício visível na clínica A'; end if;
  if exists(select 1 from public.patients where clinic_id=current_setting('test.clinic_b')::uuid) then
    raise exception 'A clínica A consegue ler a clínica B'; end if;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.owner_b'), true);
do $$ begin
  if not public.is_clinic_owner(current_setting('test.clinic_b')::uuid) or public.is_clinic_owner(current_setting('test.clinic_a')::uuid) then
    raise exception 'Permissão da clínica B incorreta'; end if;
  if not exists(select 1 from public.patients where clinic_id=current_setting('test.clinic_b')::uuid) or
     exists(select 1 from public.patients where clinic_id=current_setting('test.clinic_a')::uuid) then
    raise exception 'Isolamento da clínica B incorreto'; end if;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.admin_id'), true);
do $$ begin
  if not public.is_platform_admin() then raise exception 'Conta administrativa inválida'; end if;
  if exists(select 1 from public.patients where clinic_id in (current_setting('test.clinic_a')::uuid,current_setting('test.clinic_b')::uuid)) then
    raise exception 'Administrador consegue ler dados clínicos'; end if;
end $$;
rollback;
