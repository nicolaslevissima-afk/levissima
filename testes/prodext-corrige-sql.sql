-- LEVÍSSIMA · teste da 0070: em Produções externas, quem tem a marca "corrige e cancela os lançamentos que fez"
-- cancela (e corrige: cancela o original e inclui o novo) os PRÓPRIOS lançamentos mesmo com o login "só inclui".
-- Rodar: createdb t && psql -d t -f testes/turnos-banco.sql && psql -d t -f testes/permissoes-banco.sql
--        && psql -d t -f testes/prodext-corrige-sql.sql
\set ON_ERROR_STOP 1
-- o que a 0070 encontra no banco de verdade (0014, 0045, 0048, 0066, 0068, 0069)
create function public.chamado_visivel_0045(d jsonb) returns boolean language sql stable as $$ select false $$;
create function public.tarefa_visivel_0066(d jsonb) returns boolean language sql stable as $$ select false $$;
create function public.mp_edita_0068(p_area text) returns boolean language sql stable as $$ select false $$;
create function public.cad_motoristas_0069() returns boolean language sql stable as $$ select false $$;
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
create policy "so_inclui_nao_altera_0014" on public.docs as restrictive for update to authenticated
  using (not (select public.so_inclui())) with check (not (select public.so_inclui()));
create policy "so_inclui_nao_apaga_0014" on public.docs as restrictive for delete to authenticated using (not (select public.so_inclui()));

insert into public.docs (colecao, id, data) values
 ('equipe', 'th', '{"nome":"Lança Um","veProdExternas":true,"pxCorrigeLanc":true}'),
 ('equipe', 'sem', '{"nome":"Lança Dois","veProdExternas":true}'),
 ('equipe', 'naove', '{"nome":"Lança Três","pxCorrigeLanc":true}'),
 ('prodext-movs', 'pm1', '{"fonteId":"pedra-bela","tipo":"producao","data":"2026-12-10","itens":[{"item":"p:510-natural","qtd":100}],"efeitos":[{"item":"p:510-natural","local":"fonte","qtd":100}],"por":"Lança Um","porRef":"escritorio:th"}'),
 ('prodext-movs', 'pm2', '{"fonteId":"pedra-bela","tipo":"producao","data":"2026-12-11","itens":[{"item":"p:510-natural","qtd":50}],"efeitos":[{"item":"p:510-natural","local":"fonte","qtd":50}],"por":"Lança Um","porRef":"escritorio:th"}'),
 ('prodext-movs', 'pm3', '{"fonteId":"pedra-bela","tipo":"transferencia","data":"2026-12-12","itens":[{"item":"p:510-natural","qtd":20}],"por":"Lança Dois","porRef":"escritorio:sem"}'),
 ('prodext-movs', 'pm4', '{"fonteId":"atibaia","tipo":"producao","data":"2026-12-12","itens":[{"item":"p:510-natural","qtd":10}],"por":"Lança Um","porRef":"escritorio:th","cancelado":true,"motivoCancel":"lançado em dobro"}');
\i supabase/migrations/0070_prodext_corrige_lancamento.sql
\i supabase/migrations/0070_prodext_corrige_lancamento.sql

create function pg_temp.como(p text, r text, si boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('app_metadata', json_build_object('papel', p, 'ref', r, 'so_inclui', si, 'so_ver', false, 'modulos', '[]'::json))::text, false); $$;
create function pg_temp.tenta(sql text) returns text language plpgsql as $$
declare n int;
begin execute sql; get diagnostics n = row_count; return 'ok ' || n; exception when others then return 'recusado: ' || sqlerrm; end $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not c then raise exception 'FALHOU: %', m; end if; raise notice 'ok: %', m; end $$;
create function pg_temp.d(i text) returns jsonb language sql security definer as $$ select data from public.docs where colecao = 'prodext-movs' and id = i $$;

set role authenticated;

-- ===== com a marca e o login "só inclui" =====
select pg_temp.como('equipe', 'escritorio:th', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"cancelado":true,"motivoCancel":"quantidade errada","canceladoPor":"Lança Um"}' where colecao = 'prodext-movs' and id = 'pm1'$$) = 'ok 1', 'cancela o próprio lançamento com o motivo');
select pg_temp.ok(pg_temp.d('pm1') ->> 'cancelado' = 'true' and pg_temp.d('pm1') ->> 'motivoCancel' = 'quantidade errada', 'o lançamento fica cancelado com o motivo (não é apagado)');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"itens":[{"item":"p:510-natural","qtd":999}]}' where colecao = 'prodext-movs' and id = 'pm2'$$) like 'recusado%', 'não altera o próprio lançamento sem cancelar');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"cancelado":true,"motivoCancel":"  "}' where colecao = 'prodext-movs' and id = 'pm2'$$) like 'recusado%', 'não cancela sem o motivo escrito');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"cancelado":true,"motivoCancel":"não é meu"}' where colecao = 'prodext-movs' and id = 'pm3'$$) = 'ok 0', 'não cancela o lançamento de outra pessoa');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data - 'cancelado' where colecao = 'prodext-movs' and id = 'pm4'$$) = 'ok 0', 'não desfaz um cancelamento');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"cancelado":true,"motivoCancel":"trocar o dono","porRef":"escritorio:sem"}' where colecao = 'prodext-movs' and id = 'pm2'$$) like 'recusado%', 'não troca quem lançou');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'prodext-movs' and id = 'pm2'$$) = 'ok 0', 'não apaga');
-- corrigir: inclui o novo e cancela o original, juntos
select pg_temp.ok(pg_temp.tenta($$
  with novo as (insert into public.docs (colecao, id, data) values ('prodext-movs', 'pm2c', '{"fonteId":"pedra-bela","tipo":"producao","data":"2026-12-11","itens":[{"item":"p:510-natural","qtd":55}],"efeitos":[{"item":"p:510-natural","local":"fonte","qtd":55}],"por":"Lança Um","porRef":"escritorio:th","corrige":{"id":"pm2","motivo":"eram 55 fardos"}}') returning 1)
  update public.docs set data = data || '{"cancelado":true,"motivoCancel":"eram 55 fardos","corrigidoPor":"pm2c"}' where colecao = 'prodext-movs' and id = 'pm2'$$) = 'ok 1', 'corrige: o novo entra e o original fica cancelado como corrigido');
select pg_temp.ok(pg_temp.d('pm2') ->> 'corrigidoPor' = 'pm2c' and pg_temp.d('pm2c') -> 'corrige' ->> 'id' = 'pm2', 'original e correção ligados');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"cancelado":true,"motivoCancel":"corrigir de novo"}' where colecao = 'prodext-movs' and id = 'pm2c'$$) = 'ok 1', 'a correção (dele) também pode ser cancelada');

-- ===== sem a marca, "só inclui" =====
select pg_temp.como('equipe', 'escritorio:sem', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"cancelado":true,"motivoCancel":"engano"}' where colecao = 'prodext-movs' and id = 'pm3'$$) = 'ok 0', 'sem a marca e só inclui: não cancela nem o próprio');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('prodext-movs', 'pm5', '{"porRef":"escritorio:sem"}')$$) = 'ok 1', 'continua lançando');
-- marca sem ver a aba: nada
select pg_temp.como('equipe', 'escritorio:naove', true);
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('prodext-movs', 'pm6', '{"porRef":"escritorio:naove"}')$$) like 'recusado%', 'marca sem ver Produções externas: nada');
-- sem "só inclui" (edita): como antes, cancela qualquer um
select pg_temp.como('equipe', 'escritorio:sem', false);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"cancelado":true,"motivoCancel":"engano"}' where colecao = 'prodext-movs' and id = 'pm3'$$) = 'ok 1', 'quem edita: cancela como antes');
-- senha mestre
select pg_temp.como('mestre', 'mestre', false);
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'prodext-movs' and id = 'pm5'$$) = 'ok 1', 'senha mestre apaga');
reset role;
\echo 'TUDO OK'
