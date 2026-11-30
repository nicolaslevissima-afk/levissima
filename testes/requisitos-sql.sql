-- LEVÍSSIMA · teste da 0066: quem elabora documentos inclui requisitos normativos na lista (só acrescenta).
-- Rodar: createdb t && psql -d t -f testes/turnos-banco.sql && psql -d t -f testes/permissoes-banco.sql
--        && psql -d t -f testes/requisitos-banco.sql && psql -d t -f supabase/migrations/0066_qualidade_incluir_requisitos.sql
--        && psql -d t -f testes/requisitos-sql.sql
\set ON_ERROR_STOP 1
create or replace function pg_temp.como(p text, r text, extra jsonb default '{}') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('app_metadata', jsonb_build_object('papel', p, 'ref', r) || extra)::text, true); $$;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not c then raise exception 'FALHOU: %', m; end if; raise notice 'ok: %', m; end $$;
create or replace function pg_temp.normas() returns jsonb language sql as $$
  select coalesce((select data -> 'normas' from public.docs where colecao = 'qualidade-doc-config' and id = 'config'), '[]'::jsonb); $$;
insert into public.docs (colecao, id, data) values ('equipe', 'quali', '{"nome":"Quali"}'), ('equipe', 'gestora', '{"nome":"Gestora","gestorDocumentos":true}');

-- sem lista gravada: começa pela lista padrão do app e acrescenta a nova (acesso "só inclui" da Qualidade)
begin;
set local role authenticated;
select pg_temp.como('equipe', 'escritorio:quali', '{"modulos":["abas","aba:qualidade","inclui:qualidade"],"so_inclui":true}');
select pg_temp.ok(jsonb_array_length(public.qd_normas_incluir_0066(array['  Portaria   326/1997 '], array['ISO 22000:2018', 'RDC 173/2006 (água mineral)'])) = 3, 'só inclui: cria a lista com o padrão + a nova');
select pg_temp.ok(pg_temp.normas() = '["ISO 22000:2018", "RDC 173/2006 (água mineral)", "Portaria 326/1997"]'::jsonb, 'ordem e espaços: ' || pg_temp.normas()::text);
-- repetida (maiúsculas, acento, espaços) não entra
select pg_temp.ok(jsonb_array_length(public.qd_normas_incluir_0066(array['portaria 326/1997', 'RDC 173/2006 (AGUA MINERAL)'], null)) = 3, 'repetida não entra de novo');
-- várias de uma vez, no fim
select public.qd_normas_incluir_0066(array['NBR 14725', 'Codex CXS 108-1981'], null);
select pg_temp.ok(pg_temp.normas() ->> 4 = 'Codex CXS 108-1981' and jsonb_array_length(pg_temp.normas()) = 5, 'várias de uma vez, no fim');
select pg_temp.ok((select data -> 'ultimaInclusao' ->> 'ref' from public.docs where colecao = 'qualidade-doc-config' and id = 'config') = 'escritorio:quali', 'grava quem incluiu');
-- gravar direto o config continua barrado para quem não aprova documentos
do $$ begin
  update public.docs set data = '{"normas":["só uma"]}' where colecao = 'qualidade-doc-config' and id = 'config';
  if found then raise exception 'FALHOU: alterou a lista direto'; end if;
  raise notice 'ok: alterar direto não passa (nenhuma linha)';
exception when insufficient_privilege then raise notice 'ok: alterar direto recusado';
end $$;
commit;

-- regras: texto curto/longo, mais de 50, só visualiza, sem a aba
begin;
set local role authenticated;
select pg_temp.como('equipe', 'escritorio:quali', '{"modulos":["abas","aba:qualidade"]}');
do $$ begin perform public.qd_normas_incluir_0066(array['x'], null); raise exception 'FALHOU: aceitou 1 letra';
exception when invalid_parameter_value then raise notice 'ok: 1 letra recusada'; end $$;
do $$ begin perform public.qd_normas_incluir_0066(array[repeat('a', 121)], null); raise exception 'FALHOU: aceitou 121 letras';
exception when invalid_parameter_value then raise notice 'ok: 121 letras recusadas'; end $$;
do $$ begin perform public.qd_normas_incluir_0066(array(select 'Norma ' || g from generate_series(1, 51) g), null); raise exception 'FALHOU: aceitou 51 de uma vez';
exception when invalid_parameter_value then raise notice 'ok: 51 de uma vez recusadas'; end $$;
do $$ begin perform public.qd_normas_incluir_0066('{}'::text[], null); raise exception 'FALHOU: aceitou vazio';
exception when invalid_parameter_value then raise notice 'ok: vazio recusado'; end $$;
select pg_temp.como('equipe', 'escritorio:quali', '{"modulos":["abas","aba:qualidade","ver:qualidade"]}');
do $$ begin perform public.qd_normas_incluir_0066(array['Norma A'], null); raise exception 'FALHOU: só visualiza incluiu';
exception when insufficient_privilege then raise notice 'ok: "ver:qualidade" recusado'; end $$;
select pg_temp.como('equipe', 'escritorio:quali', '{"modulos":["abas","aba:qualidade"],"so_ver":true}');
do $$ begin perform public.qd_normas_incluir_0066(array['Norma A'], null); raise exception 'FALHOU: so_ver incluiu';
exception when insufficient_privilege then raise notice 'ok: so_ver recusado'; end $$;
select pg_temp.como('equipe', 'escritorio:outro', '{"modulos":["abas","aba:cargas"]}');
do $$ begin perform public.qd_normas_incluir_0066(array['Norma A'], null); raise exception 'FALHOU: sem a aba incluiu';
exception when insufficient_privilege then raise notice 'ok: sem a aba Qualidade recusado'; end $$;
select pg_temp.como('motorista', 'motorista:x');
do $$ begin perform public.qd_normas_incluir_0066(array['Norma A'], null); raise exception 'FALHOU: motorista incluiu';
exception when insufficient_privilege then raise notice 'ok: motorista recusado'; end $$;
select pg_temp.como('mestre', 'mestre');
select pg_temp.ok(jsonb_array_length(pg_temp.normas()) = 5, 'nada mudou com as recusas');
commit;

-- limite de 300; quem aprova documentos continua gravando a lista inteira direto; senha mestre inclui
begin;
set local role authenticated;
select pg_temp.como('equipe', 'escritorio:gestora', '{"modulos":["abas","aba:qualidade"]}');
update public.docs set data = jsonb_set(data, '{normas}', (select jsonb_agg('Norma ' || g) from generate_series(1, 299) g)) where colecao = 'qualidade-doc-config' and id = 'config';
select pg_temp.ok(jsonb_array_length(pg_temp.normas()) = 299, 'quem aprova documentos grava a lista direto (299)');
select pg_temp.como('mestre', 'mestre');
select public.qd_normas_incluir_0066(array['Norma 300'], null);
select pg_temp.ok(jsonb_array_length(pg_temp.normas()) = 300, 'senha mestre inclui a 300ª');
do $$ begin perform public.qd_normas_incluir_0066(array['Norma 301'], null); raise exception 'FALHOU: passou de 300';
exception when invalid_parameter_value then raise notice 'ok: 301ª recusada'; end $$;
select pg_temp.ok(jsonb_array_length(public.qd_normas_incluir_0066(array['norma 12'], null)) = 300, 'repetida com a lista cheia não dá erro');
commit;
select 'requisitos-sql: tudo ok' as resultado;
