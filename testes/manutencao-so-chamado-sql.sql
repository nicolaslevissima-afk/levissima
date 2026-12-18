-- LEVÍSSIMA · teste da 0071: Manutenção das máquinas "só abre chamado".
-- Rodar: createdb t && psql -d t -f testes/turnos-banco.sql && psql -d t -f testes/permissoes-banco.sql
--        && psql -d t -f testes/manutencao-so-chamado-sql.sql
\set ON_ERROR_STOP 1
-- o que a 0071 encontra no banco de verdade (0003: modulo_docs e pode_modulo)
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant execute on function auth.uid() to authenticated, anon;
create table public.modulo_docs (modulo text not null, caminho text not null, id text not null, dados jsonb not null default '{}'::jsonb, atualizado_em timestamptz not null default now(), primary key (modulo, caminho, id));
alter table public.modulo_docs enable row level security;
grant select, insert, update, delete on public.modulo_docs to authenticated;
create function public.pode_modulo(p_modulo text) returns boolean language sql stable as $$
  select public.papel_atual() = 'mestre'
      or (public.papel_atual() in ('equipe', 'setor')
          and coalesce((auth.jwt() -> 'app_metadata' -> 'modulos') ?| array[p_modulo, p_modulo || ':gerir'], false)); $$;
create policy modulo_le on public.modulo_docs for select to authenticated using (public.pode_modulo(modulo));
create policy modulo_grava on public.modulo_docs for insert to authenticated with check (public.pode_modulo(modulo));
create policy modulo_altera on public.modulo_docs for update to authenticated using (public.pode_modulo(modulo)) with check (public.pode_modulo(modulo));
create policy modulo_apaga on public.modulo_docs for delete to authenticated using (public.pode_modulo(modulo));

insert into public.docs (colecao, id, data) values
 ('equipe', 'lider-a', '{"nome":"Líder A","manutSoChamado":true}'),
 ('equipe', 'tec-b', '{"nome":"Técnico B"}'),
 ('equipe', 'ger-c', '{"nome":"Gerente C","manutSoChamado":true}');
insert into public.modulo_docs (modulo, caminho, id, dados) values
 ('manutencao', 'equipamentos', 'eq1', '{"nome":"Enchedora","linha":"retornavel"}'),
 ('manutencao', 'config', 'contador', '{"chamado":10}'),
 ('manutencao', 'config', 'geral', '{"x":1}'),
 ('manutencao', 'chamados', 'ch1', '{"n":9,"status":"atendimento","abertoPorId":"00000000-0000-0000-0000-0000000000aa","descricao":"meu"}'),
 ('manutencao', 'chamados', 'ch2', '{"n":10,"status":"aberto","abertoPorId":"00000000-0000-0000-0000-0000000000bb","descricao":"de outro"}'),
 ('manutencao', 'preventivas', 'pv1', '{"titulo":"troca de óleo"}'),
 ('manutencao', 'pecas', 'pc1', '{"codigo":"R-1"}'),
 ('garrafoes', 'movs', 'g1', '{}');
\i supabase/migrations/0071_manutencao_so_chamado.sql
\i supabase/migrations/0071_manutencao_so_chamado.sql

create function pg_temp.como(p text, r text, sub text, mods text[]) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', sub, 'app_metadata', json_build_object('papel', p, 'ref', r, 'so_inclui', false, 'so_ver', false, 'modulos', mods))::text, false); $$;
create function pg_temp.tenta(sql text) returns text language plpgsql as $$
declare n int;
begin execute sql; get diagnostics n = row_count; return 'ok ' || n; exception when others then return 'recusado: ' || sqlerrm; end $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not c then raise exception 'FALHOU: %', m; end if; raise notice 'ok: %', m; end $$;
create function pg_temp.n(cam text) returns int language sql as $$ select count(*)::int from public.modulo_docs where modulo = 'manutencao' and caminho = cam $$;

set role authenticated;

-- ===== líder com "só abre chamado" =====
select pg_temp.como('equipe', 'escritorio:lider-a', '00000000-0000-0000-0000-0000000000aa', array['abas', 'manutencao']);
select pg_temp.ok(public.manut_so_chamado_0071(), 'a marca vale');
select pg_temp.ok(pg_temp.n('equipamentos') = 1 and pg_temp.n('config') = 2, 'vê os equipamentos e a configuração (para abrir o chamado)');
select pg_temp.ok(pg_temp.n('chamados') = 1 and (select dados ->> 'descricao' from public.modulo_docs where caminho = 'chamados') = 'meu', 'vê só o chamado que ele abriu');
select pg_temp.ok(pg_temp.n('preventivas') = 0 and pg_temp.n('pecas') = 0, 'não vê preventivas nem peças');
select pg_temp.ok(pg_temp.tenta($$insert into public.modulo_docs (modulo, caminho, id, dados) values ('manutencao', 'chamados', 'ch3', '{"n":11,"status":"aberto","abertoPorId":"00000000-0000-0000-0000-0000000000aa","descricao":"vazamento"}')$$) = 'ok 1', 'abre chamado em nome próprio');
select pg_temp.ok(pg_temp.tenta($$update public.modulo_docs set dados = '{"chamado":11}' where modulo = 'manutencao' and caminho = 'config' and id = 'contador'$$) = 'ok 1', 'atualiza o contador do número');
select pg_temp.ok(pg_temp.tenta($$insert into public.modulo_docs (modulo, caminho, id, dados) values ('manutencao', 'chamados', 'ch4', '{"status":"aberto","abertoPorId":"00000000-0000-0000-0000-0000000000bb"}')$$) like 'recusado%', 'não abre chamado em nome de outro');
select pg_temp.ok(pg_temp.tenta($$insert into public.modulo_docs (modulo, caminho, id, dados) values ('manutencao', 'chamados', 'ch5', '{"status":"concluido","abertoPorId":"00000000-0000-0000-0000-0000000000aa"}')$$) like 'recusado%', 'não inclui chamado já concluído');
select pg_temp.ok(pg_temp.tenta($$update public.modulo_docs set dados = dados || '{"status":"concluido"}' where modulo = 'manutencao' and caminho = 'chamados' and id = 'ch1'$$) = 'ok 0', 'não altera chamado (nem o seu)');
select pg_temp.ok(pg_temp.tenta($$update public.modulo_docs set dados = '{"x":2}' where modulo = 'manutencao' and caminho = 'config' and id = 'geral'$$) = 'ok 0', 'não altera a configuração');
select pg_temp.ok(pg_temp.tenta($$insert into public.modulo_docs (modulo, caminho, id, dados) values ('manutencao', 'pecas', 'pc2', '{}')$$) like 'recusado%', 'não inclui peça');
select pg_temp.ok(pg_temp.tenta($$delete from public.modulo_docs where modulo = 'manutencao' and caminho = 'chamados' and id = 'ch3'$$) = 'ok 0', 'não apaga');
-- ===== técnico sem a marca: como antes =====
select pg_temp.como('equipe', 'escritorio:tec-b', '00000000-0000-0000-0000-0000000000bb', array['abas', 'manutencao']);
select pg_temp.ok(not public.manut_so_chamado_0071() and pg_temp.n('chamados') = 3 and pg_temp.n('pecas') = 1, 'sem a marca: vê tudo como antes');
select pg_temp.ok(pg_temp.tenta($$update public.modulo_docs set dados = dados || '{"status":"atendimento"}' where modulo = 'manutencao' and caminho = 'chamados' and id = 'ch3'$$) = 'ok 1', 'sem a marca: atende o chamado');
-- ===== marca, mas gerencia o módulo: a marca não limita =====
select pg_temp.como('equipe', 'escritorio:ger-c', '00000000-0000-0000-0000-0000000000cc', array['abas', 'manutencao:gerir']);
select pg_temp.ok(not public.manut_so_chamado_0071() and pg_temp.n('preventivas') = 1, 'quem gerencia não fica limitado');
-- ===== outros módulos não mudam =====
select pg_temp.como('equipe', 'escritorio:lider-a', '00000000-0000-0000-0000-0000000000aa', array['abas', 'manutencao', 'garrafoes']);
select pg_temp.ok((select count(*) from public.modulo_docs where modulo = 'garrafoes') = 1, 'o módulo Garrafões continua igual');
reset role;
\echo 'TUDO OK'
