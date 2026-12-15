-- Additive migration. Publish a reviewed terms version separately before enabling checkout.
begin;

create table public.commercial_terms_versions (
  version text primary key check (char_length(version) between 1 and 80),
  body text not null check (char_length(body) between 100 and 100000),
  approved_at timestamptz not null,
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index commercial_terms_one_active on public.commercial_terms_versions (active) where active;
create table public.commercial_terms_acceptances (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null references public.commercial_terms_versions(version),
  accepted_at timestamptz not null default now(),
  primary key (clinic_id, version)
);
create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('access','correction','deletion')),
  status text not null default 'pending' check (status in ('pending','reviewing','completed','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  resolution text check (char_length(resolution) <= 500)
);
create unique index privacy_one_open_request on public.privacy_requests(clinic_id,kind)
  where status in ('pending','reviewing');
alter table public.commercial_terms_versions enable row level security;
alter table public.commercial_terms_acceptances enable row level security;
alter table public.privacy_requests enable row level security;
revoke all on public.commercial_terms_versions, public.commercial_terms_acceptances, public.privacy_requests from public, anon, authenticated;
grant select, insert, update on public.commercial_terms_versions to service_role;

-- Owners retain access to privacy requests even when commercial access is suspended.
create function public.my_verified_clinic_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.clinics c join auth.users u on u.id = c.owner_id
  where c.owner_id = auth.uid() and not c.is_demo and u.email_confirmed_at is not null
    and not public.is_platform_admin();
$$;
create function public.my_commercial_terms() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare clinic uuid := public.my_verified_clinic_id(); result jsonb;
begin
  if clinic is null then raise exception 'Clínica verificada obrigatória' using errcode = '42501'; end if;
  select jsonb_build_object('version', t.version, 'body', t.body, 'accepted', exists (
    select 1 from public.commercial_terms_acceptances a where a.clinic_id = clinic and a.version = t.version
  )) into result from public.commercial_terms_versions t where t.active and t.approved_at <= now();
  return result;
end;
$$;
create function public.accept_commercial_terms(expected_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare clinic uuid := public.my_verified_clinic_id();
begin
  if clinic is null then raise exception 'Clínica verificada obrigatória' using errcode = '42501'; end if;
  perform 1 from public.commercial_terms_versions t where t.version = expected_version and t.active and t.approved_at <= now() for share;
  if not found then raise exception 'Versão dos termos indisponível' using errcode = '22023'; end if;
  insert into public.commercial_terms_acceptances(clinic_id,user_id,version) values (clinic,auth.uid(),expected_version)
    on conflict (clinic_id,version) do nothing;
end;
$$;
create function public.request_clinic_privacy(kind_requested text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare clinic uuid := public.my_verified_clinic_id(); request_id uuid;
begin
  if clinic is null then raise exception 'Clínica verificada obrigatória' using errcode = '42501'; end if;
  if kind_requested is null or kind_requested not in ('access','correction','deletion') then
    raise exception 'Tipo inválido' using errcode = '22023';
  end if;
  insert into public.privacy_requests(clinic_id,requested_by,kind) values (clinic,auth.uid(),kind_requested)
    on conflict do nothing returning id into request_id;
  if request_id is null then
    select r.id into request_id from public.privacy_requests r where r.clinic_id = clinic
      and r.kind = kind_requested and r.status in ('pending','reviewing');
  end if;
  return request_id;
end;
$$;
create function public.my_privacy_requests() returns table(id uuid,kind text,status text,created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id,r.kind,r.status,r.created_at from public.privacy_requests r
  where r.clinic_id = public.my_verified_clinic_id() order by r.created_at desc limit 50;
$$;
create function public.admin_privacy_requests() returns table(id uuid,clinic_name text,kind text,status text,created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso administrativo obrigatório' using errcode = '42501'; end if;
  return query select r.id, c.name, r.kind, r.status, r.created_at from public.privacy_requests r
    join public.clinics c on c.id = r.clinic_id order by r.created_at desc limit 200;
end;
$$;
create function public.review_privacy_request(request_id uuid, next_status text, resolution_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso administrativo obrigatório' using errcode = '42501'; end if;
  if next_status not in ('reviewing','completed','rejected') or next_status is null or
     (next_status in ('completed','rejected') and (resolution_note is null or char_length(trim(resolution_note)) < 8)) or
     char_length(coalesce(resolution_note,'')) > 500 then raise exception 'Informe um estado e justificativa válidos' using errcode = '22023'; end if;
  update public.privacy_requests set status = next_status, resolution = nullif(trim(resolution_note),''),
    reviewed_by = auth.uid(), updated_at = now() where id = request_id and status in ('pending','reviewing');
  if not found then raise exception 'Solicitação encerrada ou não encontrada' using errcode = '22023'; end if;
end;
$$;
revoke all on function public.my_verified_clinic_id(), public.my_commercial_terms(), public.accept_commercial_terms(text),
  public.request_clinic_privacy(text), public.my_privacy_requests(), public.admin_privacy_requests(),
  public.review_privacy_request(uuid,text,text) from public, anon, authenticated;
grant execute on function public.my_commercial_terms(), public.accept_commercial_terms(text),
  public.request_clinic_privacy(text), public.my_privacy_requests(), public.admin_privacy_requests(),
  public.review_privacy_request(uuid,text,text) to authenticated;
commit;
