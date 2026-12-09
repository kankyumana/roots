-- Roots, hosted. Run this once in a Supabase project's SQL Editor (it is safe to run again).
-- Families who do not want to set up a Google Sheet can start a tree here instead.
-- Each tree is one row: the people and links as JSON, guarded by an optional family word.
-- The page applies every change with the same rules as the Sheet version, then saves
-- with the version it started from, so two relatives saving at once cannot overwrite each other.

create extension if not exists pgcrypto;

create table if not exists public.roots_trees (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  code_hash text not null default '',
  data jsonb not null default '{"people": {}, "links": {}}'::jsonb,
  activity jsonb not null default '[]'::jsonb,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.roots_media (
  id uuid primary key default gen_random_uuid(),
  tree uuid not null references public.roots_trees on delete cascade,
  mime text not null,
  b64 text not null check (char_length(b64) <= 4000000),
  created_at timestamptz not null default now()
);
create table if not exists public.roots_emails (
  tree uuid not null references public.roots_trees on delete cascade,
  name text not null default '', email text not null, joined timestamptz not null default now(),
  primary key (tree, email)
);
-- nobody reads the tables directly: everything goes through the functions below
alter table public.roots_trees enable row level security;
alter table public.roots_media enable row level security;
alter table public.roots_emails enable row level security;

create or replace function public.roots_check(t uuid, code text) returns public.roots_trees
language plpgsql security definer set search_path = public, extensions as $$
declare r roots_trees;
begin
  select * into r from roots_trees where id = t;
  if r.id is null then raise exception 'That family tree is not here any more.'; end if;
  if r.code_hash <> '' and crypt(lower(trim(coalesce(code, ''))), r.code_hash) <> r.code_hash then raise exception 'CODE'; end if;
  return r;
end $$;

-- people who asked to keep their details private show only their name and place in the family
create or replace function public.roots_redact(d jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object('links', coalesce(d -> 'links', '{}'::jsonb), 'people', coalesce((
    select jsonb_object_agg(k, case when coalesce((v ->> 'private')::boolean, false)
      then jsonb_build_object('id', v -> 'id', 'name', v -> 'name', 'gender', v -> 'gender', 'living', v -> 'living', 'order', v -> 'order', 'private', true, 'facts', '[]'::jsonb, 'memories', '[]'::jsonb)
      else v end)
    from jsonb_each(coalesce(d -> 'people', '{}'::jsonb)) as e(k, v)), '{}'::jsonb))
$$;

create or replace function public.roots_create(name text, code text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare id uuid;
begin
  insert into roots_trees (name, code_hash) values (left(trim(name), 80), case when trim(coalesce(code, '')) = '' then '' else crypt(lower(trim(code)), gen_salt('bf')) end)
  returning roots_trees.id into id;
  return id;
end $$;

create or replace function public.roots_load(t uuid, code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r roots_trees; d jsonb;
begin
  r := roots_check(t, code);
  d := roots_redact(r.data);
  return jsonb_build_object('people', d -> 'people', 'links', d -> 'links', 'activity', r.activity, 'familyName', r.name, 'hasCode', r.code_hash <> '', 'version', r.version::text);
end $$;

create or replace function public.roots_version(t uuid, code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin return (roots_check(t, code)).version::text; end $$;

-- save the whole tree, but only if nobody else saved since this page loaded it
create or replace function public.roots_save(t uuid, code text, base int, d jsonb, log jsonb, who text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r roots_trees; merged jsonb; ent jsonb := '[]'::jsonb; x text;
begin
  r := roots_check(t, code);
  if r.version <> base then raise exception 'CONFLICT'; end if;
  if octet_length(d::text) > 5000000 then raise exception 'This tree is too big to save here.'; end if;
  -- keep the hidden details of private people: the page never saw them
  merged := d;
  select coalesce(jsonb_object_agg(k, case when coalesce((v ->> 'private')::boolean, false) and r.data -> 'people' ? k
      then (r.data -> 'people' -> k) || jsonb_build_object('name', v -> 'name', 'private', true)
      else v end), '{}'::jsonb)
    into merged from jsonb_each(coalesce(d -> 'people', '{}'::jsonb)) as e(k, v);
  for x in select jsonb_array_elements_text(coalesce(log, '[]'::jsonb)) loop
    ent := ent || jsonb_build_array(jsonb_build_object('when', now(), 'who', left(coalesce(nullif(trim(who), ''), 'Someone'), 80), 'what', left(x, 200)));
  end loop;
  update roots_trees set data = jsonb_build_object('people', merged, 'links', coalesce(d -> 'links', '{}'::jsonb)),
    activity = (select coalesce(jsonb_agg(a), '[]'::jsonb) from (select a from jsonb_array_elements(ent || activity) a limit 200) z),
    version = version + 1, updated_at = now()
  where id = t;
  return roots_load(t, code);
end $$;

create or replace function public.roots_add_media(t uuid, code text, mime text, b64 text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare id uuid;
begin
  perform roots_check(t, code);
  if mime !~ '^audio/[a-z0-9.+-]+$' then raise exception 'Only sound recordings can be saved here.'; end if;
  insert into roots_media (tree, mime, b64) values (t, mime, b64) returning roots_media.id into id;
  return 'media:' || id::text;
end $$;

create or replace function public.roots_media(t uuid, code text, m uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r roots_media;
begin
  perform roots_check(t, code);
  select * into r from roots_media where id = m and tree = t;
  if r.id is null then return null; end if;
  return jsonb_build_object('mime', r.mime, 'b64', r.b64);
end $$;

create or replace function public.roots_subscribe(t uuid, code text, name text, email text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform roots_check(t, code);
  if email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email address does not look right.'; end if;
  insert into roots_emails (tree, name, email) values (t, left(coalesce(name, ''), 80), lower(trim(email))) on conflict do nothing;
  return 'Done. The family will know you want to hear more.';
end $$;

revoke all on function public.roots_check(uuid, text) from public, anon, authenticated;
grant execute on function public.roots_create(text, text), public.roots_load(uuid, text), public.roots_version(uuid, text),
  public.roots_save(uuid, text, int, jsonb, jsonb, text), public.roots_add_media(uuid, text, text, text), public.roots_media(uuid, text, uuid),
  public.roots_subscribe(uuid, text, text, text) to anon, authenticated;

-- rename a family's tree
drop function if exists public.roots_rename(uuid, text, text);
create or replace function public.roots_rename(t uuid, code text, nm text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform roots_check(t, code);
  if trim(coalesce(nm, '')) = '' then raise exception 'Please type a name.'; end if;
  update roots_trees set name = left(trim(nm), 80), version = version + 1, updated_at = now() where id = t;
end $$;
grant execute on function public.roots_rename(uuid, text, text) to anon, authenticated;
