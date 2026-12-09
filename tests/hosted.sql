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
