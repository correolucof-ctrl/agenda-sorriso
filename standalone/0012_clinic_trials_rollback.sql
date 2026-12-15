-- Reversão segura somente antes da criação de qualquer teste.
begin;
lock table public.clinic_trials in access exclusive mode;
do $$ begin
  if exists (select 1 from public.clinic_trials) then
    raise exception 'Existem testes registrados. Preserve os dados e reverta com um plano de migração específico.';
  end if;
end $$;
drop function public.manage_clinic_trial(uuid,text,text);
drop function public.admin_clinic_trials();
drop function public.my_clinic_trial();
drop table public.clinic_trial_events;
drop table public.clinic_trials;
create or replace function public.refresh_clinic_credits(p_clinic_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare quota integer; w public.credit_wallets%rowtype;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select case a.plan when 'essencial' then 300 when 'crescimento' then 800
    when 'profissional' then 2000 else 0 end into quota
  from public.commercial_access a join public.billing_subscriptions b on b.clinic_id=a.clinic_id
  where a.clinic_id=p_clinic_id and a.status='approved' and a.expires_at>now()
    and b.status in ('active','trialing') and b.current_period_end>now();
  if quota is null or quota=0 then raise exception 'Assinatura inativa' using errcode='42501'; end if;
  select * into w from public.credit_wallets where clinic_id=p_clinic_id for update;
  if not found then
    insert into public.credit_wallets(clinic_id,period_start,period_end,included_remaining)
      values(p_clinic_id,now(),now()+interval '1 month',quota) on conflict(clinic_id) do nothing;
  elsif w.period_end<=now() then
    update public.credit_wallets set period_start=now(),period_end=now()+interval '1 month',
      included_remaining=quota,updated_at=now() where clinic_id=p_clinic_id;
  end if;
end;
$$;
revoke all on function public.refresh_clinic_credits(uuid) from public,anon,authenticated;
grant execute on function public.refresh_clinic_credits(uuid) to service_role;
commit;
