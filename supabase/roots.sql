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
  if (select count(*) from roots_trees where created_at > now() - interval '1 hour') >= 60 then raise exception 'Too many new trees right now. Please try again in an hour.'; end if;
  insert into roots_trees (name, code_hash) values (left(trim(name), 80), case when trim(coalesce(code, '')) = '' then '' else crypt(lower(trim(code)), gen_salt('bf', 10)) end)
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
create table if not exists public.roots_history (
  id uuid primary key default gen_random_uuid(),
  tree uuid not null references public.roots_trees on delete cascade,
  version int not null, who text not null default '', at timestamptz not null default now(),
  data jsonb not null
);
create index if not exists roots_history_tree on public.roots_history (tree, at desc);
alter table public.roots_history enable row level security;

create or replace function public.roots_save(t uuid, code text, base int, d jsonb, log jsonb, who text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r roots_trees; merged jsonb; ent jsonb := '[]'::jsonb; x text;
begin
  r := roots_check(t, code);
  if r.version <> base then raise exception 'CONFLICT'; end if;
  if octet_length(d::text) > 5000000 then raise exception 'This tree is too big to save here.'; end if;
  -- keep the hidden details of private people: the page never saw them
  merged := d;
  -- someone showing their details again gets them back, not the hidden copy the page held
  select coalesce(jsonb_object_agg(k, case
      when coalesce((v ->> 'private')::boolean, false) and r.data -> 'people' ? k
        then (r.data -> 'people' -> k) || jsonb_build_object('name', v -> 'name', 'private', true)
      when coalesce((r.data -> 'people' -> k ->> 'private')::boolean, false) and not coalesce((v ->> 'private')::boolean, false)
        then (r.data -> 'people' -> k) || jsonb_build_object('name', v -> 'name', 'private', false)
      else v end), '{}'::jsonb)
    into merged from jsonb_each(coalesce(d -> 'people', '{}'::jsonb)) as e(k, v);
  -- a save that would take out many people at once is refused: removing is one person at a time
  if (select count(*) from jsonb_object_keys(coalesce(r.data -> 'people', '{}'::jsonb)) k where not merged ? k) > 3 then
    raise exception 'That change would remove too many people at once.';
  end if;
  -- keep the tree as it was, so a mistake can be undone
  insert into roots_history (tree, version, who, data) values (t, r.version, left(coalesce(nullif(trim(who), ''), 'Someone'), 80), r.data);
  delete from roots_history where tree = t and id not in (select id from roots_history where tree = t order by at desc limit 60);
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
  if mime !~ '^(audio/[a-z0-9.+-]+|image/(jpeg|png|webp))$' then raise exception 'Only sound recordings and photos can be saved here.'; end if;
  if (select count(*) from roots_media where tree = t) >= 600 then raise exception 'This tree has as many recordings and photos as it can hold.'; end if;
  if (select count(*) from roots_media where tree = t and created_at > now() - interval '1 hour') >= 40 then raise exception 'Too many uploads in one hour. Please try again later.'; end if;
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
  return 'Done. The family newsletter will come to you on the 1st of each month.';
end $$;

revoke all on function public.roots_check(uuid, text) from public, anon, authenticated;
grant execute on function public.roots_create(text, text), public.roots_load(uuid, text), public.roots_version(uuid, text),
  public.roots_save(uuid, text, int, jsonb, jsonb, text), public.roots_add_media(uuid, text, text, text), public.roots_media(uuid, text, uuid),
  public.roots_subscribe(uuid, text, text, text) to anon, authenticated;

-- the person who started a tree keeps a key in their browser; only they can rename it
alter table public.roots_trees add column if not exists owner_hash text not null default '';
-- the first browser to claim a tree becomes its keeper (done straight after it is started)
create or replace function public.roots_claim(t uuid, owner text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if char_length(coalesce(owner, '')) < 20 then raise exception 'Bad key.'; end if;
  update roots_trees set owner_hash = crypt(owner, gen_salt('bf')) where id = t and owner_hash = '';
  return roots_owner(t, owner);
end $$;
create or replace function public.roots_owner(t uuid, owner text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  select owner_hash into h from roots_trees where id = t;
  if h is null then return 'no'; end if;
  if h = '' then return 'none'; end if;
  return case when crypt(coalesce(owner, ''), h) = h then 'yes' else 'no' end;
end $$;
drop function if exists public.roots_rename(uuid, text, text);
create or replace function public.roots_rename(t uuid, code text, nm text, owner text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform roots_check(t, code);
  if roots_owner(t, owner) <> 'yes' then raise exception 'Only the person who started this tree can change its name.'; end if;
  if trim(coalesce(nm, '')) = '' then raise exception 'Please type a name.'; end if;
  update roots_trees set name = left(trim(nm), 80), version = version + 1, updated_at = now() where id = t;
end $$;
grant execute on function public.roots_rename(uuid, text, text, text), public.roots_claim(uuid, text), public.roots_owner(uuid, text) to anon, authenticated;

-- ---------- family news and the monthly newsletter ----------
-- Relatives share news and photos in the app. On the 24th everyone on the list is asked for news;
-- on the 1st the newsletter goes out. The emails are sent by the Roots mailer (an Apps Script web app),
-- whose link and secret live in roots_settings:
--   insert into roots_settings values ('mailer_url', 'https://script.google.com/macros/s/…/exec'), ('mailer_secret', 'a long word')
--     on conflict (key) do update set value = excluded.value;
create table if not exists public.roots_news (
  id uuid primary key default gen_random_uuid(),
  tree uuid not null references public.roots_trees on delete cascade,
  at timestamptz not null default now(),
  who text not null default '',
  txt text not null default '' check (char_length(txt) <= 2000),
  person text not null default '',
  images text[] not null default '{}'
);
create index if not exists roots_news_tree on public.roots_news (tree, at);
create table if not exists public.roots_settings (key text primary key, value text not null default '');
alter table public.roots_news enable row level security;
alter table public.roots_settings enable row level security;

create or replace function public.roots_news_list(t uuid, code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform roots_check(t, code);
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', at, 'who', who, 'text', txt, 'person', person, 'images', to_jsonb(images)) order by at desc)
    from roots_news where tree = t and at >= date_trunc('month', now()) - interval '1 month'), '[]'::jsonb);
end $$;

create or replace function public.roots_add_news(t uuid, code text, who text, txt text, person text, images text[]) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform roots_check(t, code);
  if trim(coalesce(txt, '')) = '' and coalesce(array_length(images, 1), 0) = 0 then raise exception 'Write a few words or add a photo.'; end if;
  if coalesce(array_length(images, 1), 0) > 3 then raise exception 'Three photos at most.'; end if;
  insert into roots_news (tree, who, txt, person, images)
    values (t, left(coalesce(nullif(trim(who), ''), 'Someone'), 80), left(trim(coalesce(txt, '')), 2000), left(coalesce(person, ''), 40), coalesce(images, '{}'));
  update roots_trees set activity = (select coalesce(jsonb_agg(a), '[]'::jsonb) from (select a from jsonb_array_elements(
      jsonb_build_array(jsonb_build_object('when', now(), 'who', left(coalesce(nullif(trim(who), ''), 'Someone'), 80), 'what', 'shared news for the newsletter')) || activity) a limit 200) z)
    where id = t;
  return roots_news_list(t, code);
end $$;

create or replace function public.roots_remove_news(t uuid, code text, n uuid, who text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r roots_news;
begin
  perform roots_check(t, code);
  select * into r from roots_news where id = n and tree = t;
  if r.id is not null then
    if lower(trim(r.who)) <> lower(trim(coalesce(who, ''))) then raise exception 'Only the person who shared it can take it down.'; end if;
    delete from roots_news where id = n;
  end if;
  return roots_news_list(t, code);
end $$;

-- the link at the bottom of every email: no family word needed, the tree id and address are enough
create or replace function public.roots_unsubscribe(t uuid, email text) returns text
language sql security definer set search_path = public as $$
  delete from roots_emails where tree = t and roots_emails.email = lower(trim(roots_unsubscribe.email));
  select 'Done. You will not get these emails any more.';
$$;

-- what one tree's email needs: who to send to, the tree, and the news with its photos
create or replace function public.roots_mail_payload(t uuid, kind text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r roots_trees; site text; f timestamptz; u timestamptz;
begin
  select * into r from roots_trees where id = t;
  site := coalesce((select value from roots_settings where key = 'site_url'), 'https://kankyumana.github.io/roots/');
  if kind = 'call' then f := date_trunc('month', now()); u := f + interval '1 month';
  else f := date_trunc('month', now()) - interval '1 month'; u := date_trunc('month', now()); end if;
  return jsonb_build_object(
    'kind', kind, 'family', r.name, 'link', site || '?fam=' || t::text,
    'unsub', site || '?fam=' || t::text || '&unsub=',
    'emails', (select coalesce(jsonb_agg(email), '[]'::jsonb) from roots_emails where tree = t),
    'data', case when kind = 'call' then '{"people":{},"links":{}}'::jsonb else roots_redact(r.data) end,
    'news', (select coalesce(jsonb_agg(jsonb_build_object('who', n.who, 'text', n.txt, 'person', n.person,
        'images', case when kind = 'call' then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('mime', m.mime, 'b64', m.b64)), '[]'::jsonb)
          from unnest(n.images) im join roots_media m on m.id::text = substr(im, 7) and m.tree = t) end) order by n.at), '[]'::jsonb)
      from roots_news n where n.tree = t and n.at >= f and n.at < u));
end $$;

-- called by the schedule: one request to the mailer for each tree with people on the list
create or replace function public.roots_send_monthly(kind text) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare url text; secret text; t uuid; sent int := 0; body jsonb;
begin
  url := (select value from roots_settings where key = 'mailer_url');
  secret := (select value from roots_settings where key = 'mailer_secret');
  if coalesce(url, '') = '' or coalesce(secret, '') = '' then return 0; end if;
  for t in select distinct tree from roots_emails loop
    body := roots_mail_payload(t, kind) || jsonb_build_object('secret', secret);
    perform net.http_post(url := url, body := body, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 60000);
    sent := sent + 1;
  end loop;
  return sent;
end $$;

revoke all on function public.roots_mail_payload(uuid, text), public.roots_send_monthly(text) from public, anon, authenticated;
grant execute on function public.roots_news_list(uuid, text), public.roots_add_news(uuid, text, text, text, text, text[]),
  public.roots_remove_news(uuid, text, uuid, text), public.roots_unsubscribe(uuid, text) to anon, authenticated;

-- the schedule: the 24th at 9am and the 1st at 8am, Lagos time (8am and 7am UTC)
do $$ begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname in ('roots-news-call', 'roots-newsletter');
  perform cron.schedule('roots-news-call', '0 8 24 * *', $c$select public.roots_send_monthly('call')$c$);
  perform cron.schedule('roots-newsletter', '0 7 1 * *', $c$select public.roots_send_monthly('letter')$c$);
exception when others then raise notice 'Monthly emails are not scheduled here: %', sqlerrm;
end $$;

-- ---------- for the person who started the tree: undo a big mistake, and set the family word ----------
create or replace function public.roots_history_list(t uuid, code text, owner text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform roots_check(t, code);
  if roots_owner(t, owner) <> 'yes' then raise exception 'Only the person who started this tree can see this.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', at, 'who', who, 'people', (select count(*) from jsonb_object_keys(coalesce(data -> 'people', '{}'::jsonb)))) order by at desc)
    from roots_history where tree = t), '[]'::jsonb);
end $$;
create or replace function public.roots_restore(t uuid, code text, owner text, h uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare old jsonb; r roots_trees;
begin
  r := roots_check(t, code);
  if roots_owner(t, owner) <> 'yes' then raise exception 'Only the person who started this tree can do this.'; end if;
  select data into old from roots_history where id = h and tree = t;
  if old is null then raise exception 'That copy is not here any more.'; end if;
  insert into roots_history (tree, version, who, data) values (t, r.version, 'Before a restore', r.data);
  update roots_trees set data = old, version = version + 1, updated_at = now(),
    activity = (select coalesce(jsonb_agg(a), '[]'::jsonb) from (select a from jsonb_array_elements(jsonb_build_array(jsonb_build_object('when', now(), 'who', 'The tree keeper', 'what', 'put the tree back as it was earlier')) || activity) a limit 200) z)
  where id = t;
  return roots_load(t, code);
end $$;
create or replace function public.roots_set_code(t uuid, code text, owner text, newcode text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform roots_check(t, code);
  if roots_owner(t, owner) <> 'yes' then raise exception 'Only the person who started this tree can change the family word.'; end if;
  if trim(coalesce(newcode, '')) <> '' and char_length(trim(newcode)) < 6 then raise exception 'Use at least six letters. Two words together work well.'; end if;
  update roots_trees set code_hash = case when trim(coalesce(newcode, '')) = '' then '' else crypt(lower(trim(newcode)), gen_salt('bf', 10)) end where id = t;
  return case when trim(coalesce(newcode, '')) = '' then 'The tree is open to anyone with the link.' else 'Saved. Relatives type the new family word once.' end;
end $$;
grant execute on function public.roots_history_list(uuid, text, text), public.roots_restore(uuid, text, text, uuid), public.roots_set_code(uuid, text, text, text) to anon, authenticated;
