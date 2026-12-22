-- LEVÍSSIMA · teste da 0072: quem tem a aba Fretes (sem ver Produções externas) lê de prodext-movs só as viagens das
-- fontes (produção e transferência com motorista), e não grava nem apaga nada lá.
-- Rodar: createdb t && psql -d t -f testes/turnos-banco.sql && psql -d t -f testes/permissoes-banco.sql
--        && psql -d t -f testes/viagens-fontes-sql.sql
\set ON_ERROR_STOP 1
-- o que a 0072 encontra no banco de verdade (0042, 0048)
create function public.ve_aba_marcada_0042(p_aba text) returns boolean language sql stable as $$
  select public.papel_atual() = 'mestre'
      or (public.papel_atual() = 'equipe' and coalesce((auth.jwt() -> 'app_metadata' -> 'modulos') ?& array['abas', 'aba:' || p_aba], false)); $$;
create function public.colecao_prodext_0048(p_colecao text) returns boolean language sql immutable as $$ select p_colecao in ('prodext-config', 'prodext-movs', 'prodext-cobrancas', 'prodext-laudos') $$;
create function public.prodext_pode_0048() returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := coalesce(public.ref_atual(), ''); m jsonb;
begin
  if coalesce(public.papel_atual(), '') = 'mestre' then return true; end if;
  if coalesce(public.papel_atual(), '') <> 'equipe' or r not like 'escritorio:%' then return false; end if;
  select data into m from public.docs where colecao = 'equipe' and id = substr(r, 12);
  return coalesce(m -> 'veProdExternas' = 'true'::jsonb, false);
end $$;
create policy "prodext_0048" on public.docs as restrictive for all to authenticated
  using (not public.colecao_prodext_0048(colecao) or (select public.prodext_pode_0048()))
  with check (not public.colecao_prodext_0048(colecao) or (select public.prodext_pode_0048()));
create policy "prodext_apaga_0048" on public.docs as restrictive for delete to authenticated
  using (not public.colecao_prodext_0048(colecao) or ((select public.papel_atual()) = 'mestre' and not (select public.so_inclui())));

insert into public.docs (colecao, id, data) values
 ('equipe', 'lanca', '{"nome":"Lança Um","veProdExternas":true}'),
 ('equipe', 'fin', '{"nome":"Financeiro Um"}'),
 ('equipe', 'outro', '{"nome":"Outro Um"}'),
 ('prodext-movs', 'v1', '{"fonteId":"atibaia","tipo":"producao","data":"2026-12-20","itens":[{"item":"p:1500-natural","qtd":1792}],"freteiro":{"id":"m1","nome":"Motorista Um"},"paletesViagem":16}'),
 ('prodext-movs', 'v2', '{"fonteId":"atibaia","tipo":"transferencia","data":"2026-12-21","itens":[{"item":"p:510-gas","qtd":300}],"freteiro":{"id":"","nome":"Outro Nome"}}'),
 ('prodext-movs', 'p1', '{"fonteId":"atibaia","tipo":"producao","data":"2026-12-21","itens":[{"item":"p:510-gas","qtd":10}]}'),
 ('prodext-movs', 's1', '{"fonteId":"atibaia","tipo":"saida","data":"2026-12-21","freteiro":{"id":"m1","nome":"Motorista Um"},"frete":{"fonteId":"atibaia","cidade":"Bragança"}}'),
 ('prodext-movs', 'c1', '{"fonteId":"cd-renan","tipo":"cd-entrada","data":"2026-12-21","freteiro":{"id":"m1","nome":"Motorista Um"}}'),
 ('prodext-cobrancas', 'cb1', '{"fonteId":"atibaia","valor":1000}'),
 ('prodext-config', 'atibaia', '{"nome":"Fonte Atibaia"}');
\i supabase/migrations/0072_fretes_viagens_fontes.sql
\i supabase/migrations/0072_fretes_viagens_fontes.sql

create function pg_temp.como(p text, r text, mods text[] default '{}', sv boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('app_metadata', json_build_object('papel', p, 'ref', r, 'so_inclui', false, 'so_ver', sv, 'modulos', mods))::text, false); $$;
create function pg_temp.tenta(sql text) returns text language plpgsql as $$
declare n int;
begin execute sql; get diagnostics n = row_count; return 'ok ' || n; exception when others then return 'recusado: ' || sqlerrm; end $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not c then raise exception 'FALHOU: %', m; end if; raise notice 'ok: %', m; end $$;
create function pg_temp.ids(col text) returns text language sql as $$ select coalesce(string_agg(id, ',' order by id), '') from public.docs where colecao = col $$;

set role authenticated;

-- ===== aba Fretes (edita), sem ver Produções externas =====
select pg_temp.como('equipe', 'escritorio:fin', array['abas', 'aba:fretes']);
select pg_temp.ok(pg_temp.ids('prodext-movs') = 'v1,v2', 'aba Fretes: lê só as viagens (produção e transferência com motorista): ' || pg_temp.ids('prodext-movs'));
select pg_temp.ok(pg_temp.ids('prodext-cobrancas') = '' and pg_temp.ids('prodext-config') = '', 'aba Fretes: nada das cobranças nem dos ajustes');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"paletesViagem":18}' where colecao = 'prodext-movs' and id = 'v1'$$) like 'recusado%', 'aba Fretes: não altera a viagem');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data - 'freteiro' where colecao = 'prodext-movs' and id = 'v2'$$) like 'recusado%', 'aba Fretes: não tira o motorista');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('prodext-movs', 'v9', '{"tipo":"producao","freteiro":{"id":"m1","nome":"Motorista Um"}}')$$) like 'recusado%', 'aba Fretes: não lança em Produções externas');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'prodext-movs' and id = 'v1'$$) = 'ok 0', 'aba Fretes: não apaga');
-- só visualiza a aba Fretes: também lê as viagens
select pg_temp.como('equipe', 'escritorio:fin', array['abas', 'aba:fretes', 'ver:fretes'], true);
select pg_temp.ok(pg_temp.ids('prodext-movs') = 'v1,v2', 'Fretes só visualiza: lê as viagens');
-- sem a aba Fretes e sem Produções externas: nada
select pg_temp.como('equipe', 'escritorio:outro', array['abas', 'aba:cargas']);
select pg_temp.ok(pg_temp.ids('prodext-movs') = '', 'sem a aba Fretes: nada de prodext-movs');
-- acesso compartilhado sem abas marcadas: como antes (nada)
select pg_temp.como('equipe', 'escritorio', array[]::text[]);
select pg_temp.ok(pg_temp.ids('prodext-movs') = '', 'senha da equipe sem a aba Fretes: nada');
-- motorista: nada
select pg_temp.como('motorista', 'motorista:m1', array['abas', 'aba:fretes']);
select pg_temp.ok(pg_temp.ids('prodext-movs') = '', 'login de motorista: nada');
-- quem vê Produções externas: tudo, como antes, e lança
select pg_temp.como('equipe', 'escritorio:lanca', array['abas', 'aba:cargas']);
select pg_temp.ok(pg_temp.ids('prodext-movs') = 'c1,p1,s1,v1,v2' and pg_temp.ids('prodext-cobrancas') = 'cb1', 'quem vê Produções externas: tudo, como antes');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"paletesViagem":15}' where colecao = 'prodext-movs' and id = 'v1'$$) = 'ok 1', 'quem vê Produções externas: altera como antes');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'prodext-movs' and id = 'v1'$$) = 'ok 0', 'quem vê Produções externas: não apaga (só a senha mestre)');
-- senha mestre
select pg_temp.como('mestre', 'mestre');
select pg_temp.ok(pg_temp.ids('prodext-movs') = 'c1,p1,s1,v1,v2', 'senha mestre: tudo');
reset role;
\echo 'TUDO OK'
