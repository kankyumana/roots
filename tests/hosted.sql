do $$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if; if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; end $$;
\i supabase/roots.sql
\i supabase/roots.sql
select roots_create('The Etim family', 'Ekpo') as t \gset
select roots_load(:'t', 'ekpo') ->> 'version' as v;
do $$ begin perform roots_load((select id from roots_trees limit 1), 'wrong'); raise exception 'FAIL'; exception when others then if sqlerrm <> 'CODE' then raise; end if; raise notice 'ok: wrong code refused'; end $$;
select roots_save(:'t', 'Ekpo', 1, '{"people":{"a":{"id":"a","name":"Grace","born":"1960","private":true},"b":{"id":"b","name":"Ben"}},"links":{}}', '["added Grace"]', 'Kay') -> 'people' -> 'a';
select roots_save(:'t', 'Ekpo', 2, '{"people":{"a":{"id":"a","name":"Grace","private":true,"facts":[],"memories":[]},"b":{"id":"b","name":"Ben"}},"links":{}}', '["edited Ben"]', 'Kay') ->> 'version';
select data -> 'people' -> 'a' ->> 'born' as kept_born from roots_trees where id = :'t';
do $$ begin perform roots_save((select id from roots_trees limit 1), 'ekpo', 1, '{}', '[]', 'x'); raise exception 'FAIL'; exception when others then if sqlerrm <> 'CONFLICT' then raise; end if; raise notice 'ok: stale save refused'; end $$;
select roots_add_media(:'t', 'ekpo', 'audio/webm', 'AAAA') as m \gset
select roots_media(:'t', 'ekpo', substr(:'m', 7)::uuid) ->> 'mime';
select jsonb_array_length(activity) from roots_trees where id = :'t';
select roots_claim(:'t', 'the-keeper-key-1234567890');
select roots_claim(:'t', 'someone-else-key-1234567890') as second_claim;
do $$ begin perform roots_rename((select id from roots_trees limit 1), 'ekpo', 'Nope', 'someone-else-key-1234567890'); raise exception 'FAIL'; exception when others then if sqlerrm not like 'Only the person%' then raise; end if; raise notice 'ok: only the keeper renames'; end $$;
select roots_rename(:'t', 'Ekpo', 'The Umana family', 'the-keeper-key-1234567890'); select roots_load(:'t', 'ekpo') ->> 'familyName' as renamed;
-- news and the monthly email
select roots_add_media(:'t', 'ekpo', 'image/jpeg', 'QUJD') as img \gset
select jsonb_array_length(roots_add_news(:'t', 'ekpo', 'Ada', 'A new baby!', 'a', array[:'img'])) as news_count;
do $$ begin perform roots_remove_news((select id from roots_trees limit 1), 'ekpo', (select id from roots_news limit 1), 'Ben'); raise exception 'FAIL'; exception when others then if sqlerrm not like 'Only the person%' then raise; end if; raise notice 'ok: only the sharer can remove news'; end $$;
select roots_subscribe(:'t', 'ekpo', 'Ada', 'ada@example.com');
select jsonb_array_length(roots_mail_payload(:'t', 'call') -> 'news') as call_news, roots_mail_payload(:'t', 'call') -> 'emails' as emails;
select roots_send_monthly('letter') as without_mailer;
select roots_unsubscribe(:'t', 'ADA@example.com');
select count(*) as left_on_list from roots_emails where tree = :'t';
-- safety: history, restore, no mass removal, family word
select jsonb_array_length(roots_history_list(:'t', 'ekpo', 'the-keeper-key-1234567890')) > 0 as has_history;
do $$ declare t uuid := (select id from roots_trees limit 1); v int; begin
  select version into v from roots_trees where id = t;
  perform roots_save(t, 'ekpo', v, '{"people":{},"links":{}}', '[]', 'Vandal');
  raise notice 'ok: (tree had few people, so emptying is allowed here)';
exception when others then raise notice 'refused: %', sqlerrm; end $$;
select roots_restore(:'t', 'ekpo', 'the-keeper-key-1234567890', (select id from roots_history where tree = :'t' and data -> 'people' ? 'b' order by at desc limit 1)) -> 'people' ? 'b' as restored;
do $$ begin perform roots_set_code((select id from roots_trees limit 1), 'ekpo', 'the-keeper-key-1234567890', 'abc'); raise exception 'FAIL'; exception when others then if sqlerrm not like 'Use at least%' then raise; end if; raise notice 'ok: short family words refused'; end $$;
select roots_set_code(:'t', 'ekpo', 'the-keeper-key-1234567890', 'mango tree');
select roots_load(:'t', 'Mango Tree') ->> 'familyName' as opens_with_new_word;
-- many people removed at once is refused
do $$ declare t uuid := (select id from roots_trees limit 1); v int; d jsonb := '{"people":{},"links":{}}'; i int; begin
  for i in 1..6 loop d := jsonb_set(d, array['people', 'p' || i], jsonb_build_object('id', 'p' || i, 'name', 'P' || i)); end loop;
  select version into v from roots_trees where id = t; perform roots_save(t, 'mango tree', v, d, '[]', 'Kay');
  select version into v from roots_trees where id = t; perform roots_save(t, 'mango tree', v, '{"people":{},"links":{}}', '[]', 'Vandal');
  raise exception 'FAIL';
exception when others then if sqlerrm not like 'That change would remove%' then raise; end if; raise notice 'ok: mass removal refused'; end $$;
