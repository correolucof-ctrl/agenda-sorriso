-- Reversão da 0014. Restaura refresh_clinic_credits da 0012 e remove o pagamento manual.
-- Bloqueia se já houver pagamentos manuais registrados (preserva o histórico).
begin;

do $$
begin
  if exists (select 1 from public.manual_payments) then
    raise exception 'Há pagamentos manuais registrados; migre os acessos antes de reverter';
  end if;
end $$;

create or replace function public.refresh_clinic_credits(p_clinic_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare quota integer; w public.credit_wallets%rowtype; trial_end timestamptz; paid_end timestamptz;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select case a.plan when 'essencial' then 300 when 'crescimento' then 800 when 'profissional' then 2000 end,
    case when not a.payment_required and a.expires_at=t.expires_at then t.expires_at end,
    case when b.status in ('active','trialing') and b.current_period_end>now() then b.current_period_end end
    into quota,trial_end,paid_end from public.commercial_access a
    left join public.clinic_trials t on t.clinic_id=a.clinic_id
    left join public.billing_subscriptions b on b.clinic_id=a.clinic_id
    where a.clinic_id=p_clinic_id and a.status='approved' and a.expires_at>now();
  if quota is null or (coalesce(trial_end<=now(),true) and paid_end is null) then
    raise exception 'Acesso inativo' using errcode='42501';
  end if;
  select * into w from public.credit_wallets where clinic_id=p_clinic_id for update;
  if not found then
    insert into public.credit_wallets(clinic_id,period_start,period_end,included_remaining)
      values(p_clinic_id,now(),coalesce(trial_end,now()+interval '1 month'),quota) on conflict(clinic_id) do nothing;
  elsif trial_end is null and (w.period_end<=now() or exists(
    select 1 from public.clinic_trials t where t.clinic_id=p_clinic_id and t.expires_at=w.period_end
  )) then
    update public.credit_wallets set period_start=now(),period_end=now()+interval '1 month',
      included_remaining=quota,updated_at=now() where clinic_id=p_clinic_id;
  end if;
end;
$$;
revoke all on function public.refresh_clinic_credits(uuid) from public,anon,authenticated;
grant execute on function public.refresh_clinic_credits(uuid) to service_role;

drop function public.admin_manual_payments();
drop function public.grant_manual_access(uuid,text,timestamptz,text,integer,text);
drop table public.manual_payments;

commit;
