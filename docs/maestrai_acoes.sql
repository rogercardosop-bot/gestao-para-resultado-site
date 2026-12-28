-- MaestrAI: OPTIONAL shared action registry.
-- Run only once, in the authorized Supabase SQL editor, AFTER verifying the existing
-- projetos RLS grants exactly the intended project visibility for GP/leadership/admin.
-- Does not modify existing portfolio, snapshots, authentication or agenda tables.
begin;
do $$ begin
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='projetos' and c.relrowsecurity) then
    raise exception 'Aborted: verify portfolio RLS before creating shared actions';
  end if;
end $$;

create table public.maestrai_acoes (
  id uuid primary key,
  project_key text not null check (length(project_key) between 1 and 500),
  owner text not null check (length(trim(owner)) between 1 and 120),
  due_date date not null,
  category text not null check (category in ('Prazo / go-live','Escopo / horas','Faturamento','Capacidade','Qualidade de dados','Encerramento','Outro')),
  status text not null default 'aberta' check (status in ('aberta','andamento','concluida','bloqueada')),
  description text not null check (length(trim(description)) between 1 and 1500),
  evidence text not null default '' check (length(evidence)<=1500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  created_by uuid not null default auth.uid(),
  updated_by uuid not null default auth.uid(),
  check (status <> 'concluida' or (length(trim(evidence))>0 and completed_at is not null)),
  check (status = 'concluida' or completed_at is null)
);
create index maestrai_acoes_project on public.maestrai_acoes(project_key);
alter table public.maestrai_acoes enable row level security;
revoke all on public.maestrai_acoes from public,anon,authenticated;
grant select,insert,update on public.maestrai_acoes to authenticated;
-- This subquery runs in the caller's context, subject to the existing projetos RLS.
-- Never use a SECURITY DEFINER helper that bypasses the project policies.
create policy mi_acoes_read on public.maestrai_acoes for select to authenticated using (
  auth.uid() is not null and exists (select 1 from public.projetos p where p.projeto::text=maestrai_acoes.project_key)
);
create policy mi_acoes_create on public.maestrai_acoes for insert to authenticated with check (
  auth.uid() is not null and created_by=auth.uid() and exists (select 1 from public.projetos p where p.projeto::text=maestrai_acoes.project_key)
);
create policy mi_acoes_edit on public.maestrai_acoes for update to authenticated using (
  auth.uid() is not null and exists (select 1 from public.projetos p where p.projeto::text=maestrai_acoes.project_key)
) with check (
  auth.uid() is not null and exists (select 1 from public.projetos p where p.projeto::text=maestrai_acoes.project_key)
);
create function public.mi_acoes_stamp() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op='INSERT' then
    new.created_at=now(); new.created_by=auth.uid();
  else
    if new.project_key is distinct from old.project_key then raise exception 'Projeto da ação é imutável'; end if;
    new.created_at=old.created_at; new.created_by=old.created_by;
  end if;
  new.updated_at=now(); new.updated_by=auth.uid();
  if new.status='concluida' then
    if tg_op='UPDATE' and old.status='concluida' then new.completed_at=old.completed_at;
    else new.completed_at=now(); end if;
  else new.completed_at=null; end if;
  return new;
end $$;
create trigger mi_acoes_stamp before insert or update on public.maestrai_acoes
  for each row execute function public.mi_acoes_stamp();
commit;
-- After execution, validate with GP A, GP B, leadership and revoked user:
-- only authorized projects visible; cannot insert/edit action for another GP's project;
-- no access for anon; no delete grant. Do not enable shared mode if these checks fail.
