-- Desk buddy server setup. Paste all of this into Supabase > SQL Editor and press Run.
-- Safe to run again.

create table if not exists public.groups (
  code text primary key,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);
create table if not exists public.group_members (
  grp text references public.groups(code) on delete cascade,
  user_id uuid not null,
  name text default '',
  joined_at timestamptz default now(),
  primary key (grp, user_id)
);
create table if not exists public.docs (
  grp text not null references public.groups(code) on delete cascade,
  coll text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  at bigint,
  created_by uuid default auth.uid(),
  updated_at timestamptz default now(),
  primary key (grp, coll, id)
);
create index if not exists docs_grp_coll_at on public.docs (grp, coll, at desc);
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid(),
  grp text,
  sub jsonb not null,
  created_at timestamptz default now()
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.docs enable row level security;
alter table public.push_subs enable row level security;

create or replace function public.is_member(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where grp = g and user_id = auth.uid());
$$;

create or replace function public.create_group(my_name text default '') returns text
language plpgsql security definer set search_path = public as $$
declare c text; abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  loop
    c := '';
    for i in 1..8 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    exit when not exists (select 1 from groups where code = c);
  end loop;
  insert into groups(code, created_by) values (c, auth.uid());
  insert into group_members(grp, user_id, name) values (c, auth.uid(), coalesce(my_name, ''));
  return c;
end $$;

create or replace function public.join_group(g text, my_name text default '') returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from groups where code = upper(g)) then return false; end if;
  insert into group_members(grp, user_id, name) values (upper(g), auth.uid(), coalesce(my_name, ''))
    on conflict (grp, user_id) do update set name = excluded.name;
  return true;
end $$;

drop policy if exists "members see group" on public.groups;
create policy "members see group" on public.groups for select using (public.is_member(code));

drop policy if exists "members see members" on public.group_members;
create policy "members see members" on public.group_members for select using (public.is_member(grp));
drop policy if exists "edit own name" on public.group_members;
create policy "edit own name" on public.group_members for update using (user_id = auth.uid());
drop policy if exists "leave group" on public.group_members;
create policy "leave group" on public.group_members for delete using (user_id = auth.uid());

drop policy if exists "read group docs" on public.docs;
create policy "read group docs" on public.docs for select using (public.is_member(grp));
drop policy if exists "add group docs" on public.docs;
create policy "add group docs" on public.docs for insert with check (public.is_member(grp) and created_by = auth.uid());
drop policy if exists "change own docs" on public.docs;
create policy "change own docs" on public.docs for update using (created_by = auth.uid()) with check (public.is_member(grp) and created_by = auth.uid());
drop policy if exists "delete own docs" on public.docs;
create policy "delete own docs" on public.docs for delete using (created_by = auth.uid());

drop policy if exists "own push subs" on public.push_subs;
create policy "own push subs" on public.push_subs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant execute on function public.create_group(text), public.join_group(text, text), public.is_member(text) to authenticated;

-- Keep the database small: drop docs older than 30 days, keep snapshots 14 days.
create or replace function public.cleanup_old() returns void language sql security definer set search_path = public as $$
  delete from docs where at is not null and at < (extract(epoch from now()) * 1000 - 30 * 86400000);
  delete from docs where coll = 'shots' and at < (extract(epoch from now()) * 1000 - 14 * 86400000);
$$;
grant execute on function public.cleanup_old() to authenticated;

-- Live updates.
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.group_members;
exception when duplicate_object then null; end $$;

select 'Desk buddy server is ready' as result;
