-- Clinical routing and on-call alerts. Apply before deploying the application.
begin;
create table public.clinic_on_call (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  config jsonb not null,
  approved_by uuid not null,
  approved_at timestamptz not null default now()
);
create table public.clinical_alerts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  source_message_id uuid not null unique references public.messages(id) on delete cascade,
  priority text not null check (priority in ('moderate','urgent','emergency')),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid,
  acknowledged_via text check (acknowledged_via in ('panel','primary','secondary')),
  escalated_at timestamptz
);
create index clinical_alerts_pending on public.clinical_alerts(clinic_id,created_at desc) where acknowledged_at is null;
create table public.clinical_notifications (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.clinical_alerts(id) on delete cascade,
  recipient text not null check (recipient in ('primary','secondary')),
  acknowledgment_token uuid not null unique default gen_random_uuid(),
  state text not null default 'pending' check (state in ('pending','sending','sent','failed','cancelled')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  sent_at timestamptz,
  unique(alert_id,recipient)
);
alter table public.clinic_on_call enable row level security;
alter table public.clinical_alerts enable row level security;
alter table public.clinical_notifications enable row level security;
revoke all on public.clinic_on_call,public.clinical_alerts,public.clinical_notifications from public,anon,authenticated;
grant all on public.clinic_on_call,public.clinical_alerts,public.clinical_notifications to service_role;

create function public.get_my_on_call()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('config',o.config,'approvedAt',o.approved_at)
  from public.clinic_on_call o where public.is_clinic_owner(o.clinic_id);
$$;
create function public.save_my_on_call(p_config jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
  select c.id into cid from public.clinics c where c.owner_id=auth.uid() and public.is_clinic_owner(c.id);
  if cid is null then raise exception 'Acesso negado' using errcode='42501'; end if;
  if p_config is null or p_config->>'approved' is distinct from 'true'
    or coalesce(length(trim(p_config->>'primaryName')),0) not between 3 and 120
    or coalesce(length(trim(p_config->>'secondaryName')),0) not between 3 and 120
    or coalesce(p_config->>'primaryPhone','') !~ '^\+[1-9][0-9]{9,14}$'
    or coalesce(p_config->>'secondaryPhone','') !~ '^\+[1-9][0-9]{9,14}$'
    or coalesce(p_config->>'primaryEmail','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or coalesce(p_config->>'secondaryEmail','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(p_config->>'primaryEmail')>254 or length(p_config->>'secondaryEmail')>254
    or lower(p_config->>'primaryEmail')=lower(p_config->>'secondaryEmail')
    or p_config->>'primaryPhone'=p_config->>'secondaryPhone'
    or coalesce(length(trim(p_config->>'professionalName')),0) not between 3 and 120
    or coalesce(length(trim(p_config->>'professionalRegistration')),0) not between 3 and 40
    or coalesce(length(trim(p_config->>'generalGuidance')),0) not between 10 and 500 then
    raise exception 'Configuração inválida' using errcode='22023';
  end if;
  insert into public.clinic_on_call(clinic_id,config,approved_by,approved_at)
    values(cid,p_config,auth.uid(),now())
    on conflict(clinic_id) do update set config=excluded.config,approved_by=excluded.approved_by,approved_at=now();
end;
$$;

-- Only the server can create alerts. The source must belong to this conversation.
create function public.record_clinical_alert(p_conversation uuid,p_message uuid,p_priority text)
returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; aid uuid; ch text; configured boolean;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Acesso negado' using errcode='42501'; end if;
  if p_priority not in ('moderate','urgent','emergency') then raise exception 'Prioridade inválida' using errcode='22023'; end if;
  select c.clinic_id,c.channel into cid,ch from public.conversations c join public.messages m
    on m.conversation_id=c.id and m.clinic_id=c.clinic_id
    where c.id=p_conversation and m.id=p_message and m.sender='patient';
  if cid is null then raise exception 'Mensagem não encontrada' using errcode='P0002'; end if;
  insert into public.clinical_alerts(clinic_id,conversation_id,source_message_id,priority)
    values(cid,p_conversation,p_message,p_priority) on conflict(source_message_id) do nothing returning id into aid;
  if aid is null then select id into aid from public.clinical_alerts where source_message_id=p_message; return aid; end if;
  select exists(select 1 from public.clinic_on_call where clinic_id=cid) into configured;
  -- Simulator conversations never send real notifications.
  if configured and ch='whatsapp' then
    insert into public.clinical_notifications(alert_id,recipient) values(aid,case when p_priority='moderate' then 'secondary' else 'primary' end);
  end if;
  return aid;
end;
$$;
create function public.my_clinical_alerts()
returns table(id uuid,conversation_id uuid,priority text,created_at timestamptz,acknowledged_at timestamptz,escalated_at timestamptz,delivery jsonb)
language sql stable security definer set search_path='' as $$
  select a.id,a.conversation_id,a.priority,a.created_at,a.acknowledged_at,a.escalated_at,
    coalesce((select jsonb_object_agg(n.recipient,n.state) from public.clinical_notifications n where n.alert_id=a.id),'{}'::jsonb)
  from public.clinical_alerts a where public.is_clinic_owner(a.clinic_id)
  order by a.acknowledged_at nulls first,a.created_at desc limit 100;
$$;
create function public.ack_clinical_alert(p_alert uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.clinical_alerts set acknowledged_at=coalesce(acknowledged_at,now()),
    acknowledged_by=coalesce(acknowledged_by,auth.uid()), acknowledged_via=coalesce(acknowledged_via,'panel')
    where id=p_alert and public.is_clinic_owner(clinic_id);
  if not found then raise exception 'Acesso negado' using errcode='42501'; end if;
  update public.clinical_notifications set state='cancelled',lease_until=null
    where alert_id=p_alert and state in ('pending','failed');
end;
$$;
-- The token confirms receipt only; it never grants access to patient data.
create function public.ack_clinical_notification(p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare aid uuid; recipient_type text;
begin
  select n.alert_id,n.recipient into aid,recipient_type from public.clinical_notifications n
    join public.clinical_alerts a on a.id=n.alert_id
    where n.acknowledgment_token=p_token and n.state='sent' and n.sent_at>now()-interval '24 hours'
    for update of a;
  if aid is null then return false; end if;
  update public.clinical_alerts set acknowledged_at=coalesce(acknowledged_at,now()),
    acknowledged_via=coalesce(acknowledged_via,recipient_type) where id=aid;
  update public.clinical_notifications set state='cancelled',lease_until=null
    where alert_id=aid and state in ('pending','failed');
  return true;
end;
$$;
-- Escalation is based on acknowledgment, never on delivery alone.
create function public.claim_clinical_notifications(p_limit integer default 10,p_alert uuid default null)
returns table(id uuid,recipient_email text,conversation_id uuid,priority text,acknowledgment_token uuid)
language plpgsql security definer set search_path='' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Acesso negado' using errcode='42501'; end if;
  with escalations as (
    update public.clinical_alerts a set escalated_at=now()
    where a.acknowledged_at is null and a.escalated_at is null
      and ((a.priority='urgent' and a.created_at<=now()-interval '5 minutes')
        or (a.priority='emergency' and a.created_at<=now()-interval '2 minutes'))
      and exists(select 1 from public.clinic_on_call o where o.clinic_id=a.clinic_id)
      and exists(select 1 from public.conversations c where c.id=a.conversation_id and c.channel='whatsapp')
    returning a.id
  ) insert into public.clinical_notifications(alert_id,recipient)
    select e.id,'secondary' from escalations e on conflict do nothing;
  return query
    with candidates as (
    select n.id from public.clinical_notifications n join public.clinical_alerts a on a.id=n.alert_id
      where a.acknowledged_at is null and (p_alert is null or a.id=p_alert) and n.attempts<5 and n.next_attempt_at<=now()
        and (n.state in ('pending','failed') or (n.state='sending' and n.lease_until<now()))
      order by case a.priority when 'emergency' then 0 when 'urgent' then 1 else 2 end,a.created_at
      for update of n skip locked limit greatest(1,least(p_limit,50))
    ), claimed as (
      update public.clinical_notifications n set state='sending',attempts=n.attempts+1,
        lease_until=now()+interval '2 minutes' from candidates c where n.id=c.id
      returning n.id,n.alert_id,n.recipient,n.acknowledgment_token
    ) select n.id,case n.recipient when 'primary' then o.config->>'primaryEmail' else o.config->>'secondaryEmail' end,
      a.conversation_id,a.priority,n.acknowledgment_token from claimed n join public.clinical_alerts a on a.id=n.alert_id
      join public.clinic_on_call o on o.clinic_id=a.clinic_id;
end;
$$;
create function public.finish_clinical_notification(p_id uuid,p_sent boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Acesso negado' using errcode='42501'; end if;
  update public.clinical_notifications set state=case when p_sent then 'sent' else 'failed' end,
    sent_at=case when p_sent then now() else null end,lease_until=null,
    next_attempt_at=now()+interval '2 minutes' where id=p_id and state='sending';
end;
$$;
revoke all on function public.get_my_on_call(),public.save_my_on_call(jsonb),public.my_clinical_alerts(),
  public.ack_clinical_alert(uuid),public.ack_clinical_notification(uuid),public.record_clinical_alert(uuid,uuid,text),
  public.claim_clinical_notifications(integer,uuid),public.finish_clinical_notification(uuid,boolean) from public,anon,authenticated;
grant execute on function public.get_my_on_call(),public.save_my_on_call(jsonb),public.my_clinical_alerts(),public.ack_clinical_alert(uuid) to authenticated;
grant execute on function public.ack_clinical_notification(uuid) to anon,authenticated;
grant execute on function public.record_clinical_alert(uuid,uuid,text),public.claim_clinical_notifications(integer,uuid),
  public.finish_clinical_notification(uuid,boolean) to service_role;
commit;
