-- 0014: Pagamento manual (Pix/boleto/transferência) registrado pelo administrador.
-- Libera a clínica com plano e "pago até" sem Stripe (payment_required = false) e
-- recarrega a franquia mensal de créditos enquanto o acesso manual estiver vigente.
-- Não altera dados existentes. Reversão: 0014_manual_billing_rollback.sql.
begin;

create table public.manual_payments (
  id bigint generated always as identity primary key,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  administrator_id uuid not null,
  plan text not null check (plan in ('essencial','crescimento','profissional')),
  paid_until timestamptz not null,
  method text not null check (method in ('pix','boleto','transferencia','dinheiro','outro')),
  amount_cents integer check (amount_cents is null or (amount_cents >= 0 and amount_cents <= 100000000)),
  reference text check (reference is null or length(reference) <= 120),
  created_at timestamptz not null default now()
);
create index manual_payments_clinic_idx on public.manual_payments(clinic_id, created_at desc);
alter table public.manual_payments enable row level security;
revoke all on public.manual_payments from public, anon, authenticated;
grant all on public.manual_payments to service_role;

create function public.grant_manual_access(
  target_clinic uuid, selected_plan text, paid_until timestamptz,
  payment_method text, amount_cents integer default null, payment_reference text default null
)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare a public.commercial_access%rowtype; had_access boolean; deadline timestamptz;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso administrativo obrigatório' using errcode = '42501';
  end if;
  if selected_plan is null or selected_plan not in ('essencial','crescimento','profissional') then
    raise exception 'Plano inválido' using errcode = '22023';
  end if;
  if payment_method is null or payment_method not in ('pix','boleto','transferencia','dinheiro','outro') then
    raise exception 'Forma de pagamento inválida' using errcode = '22023';
  end if;
  if paid_until is null or paid_until <= now() or paid_until > now() + interval '400 days' then
    raise exception 'Informe uma validade futura de até 400 dias' using errcode = '22023';
  end if;
  if amount_cents is not null and (amount_cents < 0 or amount_cents > 100000000) then
    raise exception 'Valor inválido' using errcode = '22023';
  end if;
  perform 1 from public.clinic_registrations r join public.clinics c on c.id = r.clinic_id
    join auth.users u on u.id = c.owner_id
    where r.clinic_id = target_clinic and not c.is_demo and u.email_confirmed_at is not null
    for update of r;
  if not found then
    raise exception 'É necessário um cadastro real com e-mail confirmado' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.billing_subscriptions b where b.clinic_id = target_clinic
    and b.status in ('active','trialing') and b.current_period_end > now()) then
    raise exception 'A clínica já possui assinatura ativa na Stripe' using errcode = '22023';
  end if;
  select * into a from public.commercial_access where clinic_id = target_clinic for update;
  had_access := found;
  deadline := paid_until;
  -- Evita coincidir com o prazo do teste gratuito: assim o teste deixa de ser
  -- administrável e o acesso passa a ser tratado como pagamento manual.
  if exists (select 1 from public.clinic_trials t where t.clinic_id = target_clinic and t.expires_at = deadline) then
    deadline := deadline + interval '1 second';
  end if;
  insert into public.commercial_access(clinic_id, status, plan, expires_at, payment_required)
    values (target_clinic, 'approved', selected_plan, deadline, false)
    on conflict (clinic_id) do update set status = 'approved', plan = excluded.plan,
      expires_at = excluded.expires_at, payment_required = false, updated_at = now();
  insert into public.commercial_access_audit(clinic_id, administrator_id, previous_status, status, plan, expires_at)
    values (target_clinic, auth.uid(), case when had_access then a.status else 'pending' end, 'approved', selected_plan, deadline);
  insert into public.manual_payments(clinic_id, administrator_id, plan, paid_until, method, amount_cents, reference)
    values (target_clinic, auth.uid(), selected_plan, deadline, payment_method, amount_cents,
      nullif(left(trim(coalesce(payment_reference, '')), 120), ''));
  return deadline;
end;
$$;
revoke all on function public.grant_manual_access(uuid,text,timestamptz,text,integer,text) from public, anon, authenticated;
grant execute on function public.grant_manual_access(uuid,text,timestamptz,text,integer,text) to authenticated;

create function public.admin_manual_payments()
returns table(clinic_id uuid, plan text, paid_until timestamptz, method text, amount_cents integer, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso administrativo obrigatório' using errcode = '42501'; end if;
  return query select distinct on (m.clinic_id) m.clinic_id, m.plan, m.paid_until, m.method, m.amount_cents, m.created_at
    from public.manual_payments m order by m.clinic_id, m.created_at desc;
end;
$$;
revoke all on function public.admin_manual_payments() from public, anon, authenticated;
grant execute on function public.admin_manual_payments() to authenticated;

-- Franquia mensal: teste (uma vez), assinatura Stripe ou pagamento manual vigente.
create or replace function public.refresh_clinic_credits(p_clinic_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare quota integer; w public.credit_wallets%rowtype; trial_end timestamptz; paid_end timestamptz; manual_end timestamptz;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select case a.plan when 'essencial' then 300 when 'crescimento' then 800 when 'profissional' then 2000 end,
    case when not a.payment_required and a.expires_at=t.expires_at then t.expires_at end,
    case when b.status in ('active','trialing') and b.current_period_end>now() then b.current_period_end end,
    case when not a.payment_required and t.expires_at is distinct from a.expires_at then a.expires_at end
    into quota,trial_end,paid_end,manual_end from public.commercial_access a
    left join public.clinic_trials t on t.clinic_id=a.clinic_id
    left join public.billing_subscriptions b on b.clinic_id=a.clinic_id
    where a.clinic_id=p_clinic_id and a.status='approved' and a.expires_at>now();
  if quota is null or (coalesce(trial_end<=now(),true) and paid_end is null and manual_end is null) then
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

commit;
