-- Administrative, free 14-day evaluations. Existing access is untouched.
begin;

create table public.clinic_trials (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  started_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > started_at)
);
create table public.clinic_trial_events (
  id bigint generated always as identity primary key,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  administrator_id uuid not null,
  action text not null check (action in ('start','extend','suspend','resume')),
  previous_expires_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.clinic_trials enable row level security;
alter table public.clinic_trial_events enable row level security;
revoke all on public.clinic_trials, public.clinic_trial_events from public, anon, authenticated;
grant all on public.clinic_trials, public.clinic_trial_events to service_role;

create function public.manage_clinic_trial(target_clinic uuid, trial_action text, selected_plan text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare t public.clinic_trials%rowtype; a public.commercial_access%rowtype;
  had_trial boolean; had_access boolean; deadline timestamptz; next_status text;
begin
  if not public.is_platform_admin() then raise exception 'Acesso administrativo obrigatório' using errcode='42501'; end if;
  if trial_action is null or trial_action not in ('start','extend','suspend','resume') then
    raise exception 'Ação inválida' using errcode='22023';
  end if;
  perform 1 from public.clinic_registrations r join public.clinics c on c.id=r.clinic_id
    join auth.users u on u.id=c.owner_id
    where r.clinic_id=target_clinic and not c.is_demo and u.email_confirmed_at is not null
    for update of r;
  if not found then raise exception 'Cadastro real com e-mail confirmado obrigatório' using errcode='P0002'; end if;
  select * into t from public.clinic_trials where clinic_id=target_clinic for update;
  had_trial := found;
  select * into a from public.commercial_access where clinic_id=target_clinic for update;
  had_access := found;
  if trial_action='start' then
    if selected_plan is null or selected_plan not in ('essencial','crescimento','profissional') then
      raise exception 'Plano inválido' using errcode='22023';
    end if;
    if had_trial or (had_access and a.status='approved' and a.expires_at>now())
      or exists(select 1 from public.billing_subscriptions b where b.clinic_id=target_clinic)
      or exists(select 1 from public.credit_wallets w where w.clinic_id=target_clinic) then
      raise exception 'Esta clínica já possui teste, acesso vigente ou histórico de cobrança' using errcode='22023';
    end if;
    deadline := now() + interval '14 days'; next_status := 'approved';
    insert into public.clinic_trials(clinic_id,started_at,expires_at) values(target_clinic,now(),deadline);
  else
    if not had_trial or not had_access or a.payment_required or a.expires_at is distinct from t.expires_at then
      raise exception 'Não há teste administrável para esta clínica' using errcode='22023';
    end if;
    selected_plan := a.plan;
    deadline := t.expires_at;
    if trial_action='extend' then
      if a.status <> 'approved' then raise exception 'Reative o teste antes de prorrogar' using errcode='22023'; end if;
      deadline := greatest(now(),t.expires_at) + interval '14 days'; next_status := 'approved';
      update public.clinic_trials set expires_at=deadline where clinic_id=target_clinic;
      update public.credit_wallets set period_end=deadline,updated_at=now()
        where clinic_id=target_clinic and period_end=t.expires_at;
    elsif trial_action='suspend' then
      if a.status <> 'approved' then raise exception 'Teste não está ativo' using errcode='22023'; end if;
      next_status := 'suspended';
    else
      if a.status <> 'suspended' or deadline<=now() then raise exception 'Teste não pode ser reativado' using errcode='22023'; end if;
      next_status := 'approved';
    end if;
  end if;
  insert into public.commercial_access(clinic_id,status,plan,expires_at,payment_required)
    values(target_clinic,next_status,selected_plan,deadline,false)
    on conflict(clinic_id) do update set status=excluded.status,plan=excluded.plan,
      expires_at=excluded.expires_at,payment_required=false,updated_at=now();
  insert into public.commercial_access_audit(clinic_id,administrator_id,previous_status,status,plan,expires_at)
    values(target_clinic,auth.uid(),coalesce(a.status,'pending'),next_status,selected_plan,deadline);
  insert into public.clinic_trial_events(clinic_id,administrator_id,action,previous_expires_at,expires_at)
    values(target_clinic,auth.uid(),trial_action,case when had_trial then t.expires_at else null end,deadline);
  return deadline;
end;
$$;

create function public.admin_clinic_trials()
returns table(clinic_id uuid, started_at timestamptz, expires_at timestamptz, manageable boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso administrativo obrigatório' using errcode='42501'; end if;
  return query select t.clinic_id,t.started_at,t.expires_at,
    coalesce(not a.payment_required and a.expires_at=t.expires_at and a.status in ('approved','suspended'),false)
    from public.clinic_trials t left join public.commercial_access a on a.clinic_id=t.clinic_id;
end;
$$;

create function public.my_clinic_trial()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('started_at',t.started_at,'expires_at',t.expires_at,'plan',a.plan,
    'manageable',coalesce(not a.payment_required and a.expires_at=t.expires_at,false))
  from public.clinic_trials t join public.clinics c on c.id=t.clinic_id
  join public.commercial_access a on a.clinic_id=t.clinic_id
  join auth.users u on u.id=c.owner_id
  where c.owner_id=auth.uid() and not c.is_demo and u.email_confirmed_at is not null;
$$;
revoke all on function public.manage_clinic_trial(uuid,text,text),public.admin_clinic_trials(),public.my_clinic_trial() from public,anon,authenticated;
grant execute on function public.manage_clinic_trial(uuid,text,text),public.admin_clinic_trials(),public.my_clinic_trial() to authenticated;

-- A trial receives the selected plan quota once. Repeated requests cannot refill it.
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
commit;
