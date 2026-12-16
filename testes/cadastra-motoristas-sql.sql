-- LEVÍSSIMA · teste da 0069: a marca "Cadastra motoristas e transportadoras" (inclui e edita; apagar só a senha mestre).
-- Rodar: createdb t && psql -d t -f testes/turnos-banco.sql && psql -d t -f testes/permissoes-banco.sql
--        && psql -d t -f testes/cadastra-motoristas-sql.sql
\set ON_ERROR_STOP 1
-- o que a 0069 encontra no banco de verdade (0014, 0021, 0042, 0045, 0066, 0068)
create function public.chamado_visivel_0045(d jsonb) returns boolean language sql stable as $$ select false $$;
create function public.tarefa_visivel_0066(d jsonb) returns boolean language sql stable as $$ select false $$;
create function public.mp_edita_0068(p_area text) returns boolean language sql stable as $$ select false $$;
create function public.ve_aba_marcada_0042(p_aba text) returns boolean language sql stable as $$
  select public.papel_atual() = 'mestre'
      or (public.papel_atual() = 'equipe' and coalesce((auth.jwt() -> 'app_metadata' -> 'modulos') ?& array['abas', 'aba:' || p_aba], false)); $$;
create function public.colecao_fretes_0042(p_colecao text) returns boolean language sql immutable as $$ select p_colecao in ('fretes', 'fretes-tabela', 'transportadoras') $$;
create policy fretes_le_0042 on public.docs as restrictive for select to authenticated
  using ((not public.colecao_fretes_0042(colecao)) or (select public.ve_aba_marcada_0042('fretes')));
create policy fretes_grava_0042 on public.docs as restrictive for insert to authenticated
  with check ((not public.colecao_fretes_0042(colecao)) or (select public.papel_atual()) = 'mestre'
              or (colecao <> 'transportadoras' and (select public.grava_aba_marcada_0042('fretes'))));
create policy fretes_altera_0042 on public.docs as restrictive for update to authenticated
  using ((not public.colecao_fretes_0042(colecao)) or (select public.papel_atual()) = 'mestre'
         or (colecao <> 'transportadoras' and (select public.grava_aba_marcada_0042('fretes'))))
  with check ((not public.colecao_fretes_0042(colecao)) or (select public.papel_atual()) = 'mestre'
              or (colecao <> 'transportadoras' and (select public.grava_aba_marcada_0042('fretes'))));
create policy fretes_apaga_0042 on public.docs as restrictive for delete to authenticated
  using ((not public.colecao_fretes_0042(colecao)) or (select public.papel_atual()) = 'mestre');
create policy "so_inclui_nao_altera_0014" on public.docs as restrictive for update to authenticated
  using (not (select public.so_inclui())) with check (not (select public.so_inclui()));
create policy "so_inclui_nao_apaga_0014" on public.docs as restrictive for delete to authenticated using (not (select public.so_inclui()));
create policy so_ver_nao_grava_0021 on public.docs as restrictive for insert to authenticated with check (not (select public.so_ver()));
create policy so_ver_nao_altera_0021 on public.docs as restrictive for update to authenticated using (not (select public.so_ver())) with check (not (select public.so_ver()));
create policy so_ver_nao_apaga_0021 on public.docs as restrictive for delete to authenticated using (not (select public.so_ver()));

insert into public.docs (colecao, id, data) values
 ('equipe', 'cad-a', '{"nome":"Cadastra A","cadastraMotoristas":true}'),
 ('equipe', 'sem-b', '{"nome":"Sem B"}'),
 ('equipe', 'fretes-c', '{"nome":"Fretes C","cadastraMotoristas":false}'),
 ('motoristas', 'm1', '{"nome":"Motorista Um","telefone":"(19) 90000-0001"}'),
 ('motoristas', 'm2', '{"nome":"Motorista Dois"}'),
 ('transportadoras', 't1', '{"nome":"Transportadora Um"}');
\i supabase/migrations/0069_cadastra_motoristas.sql
\i supabase/migrations/0069_cadastra_motoristas.sql

create function pg_temp.como(p text, r text, si boolean default false, sv boolean default false, mods text[] default '{}') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('app_metadata', json_build_object('papel', p, 'ref', r, 'so_inclui', si, 'so_ver', sv, 'modulos', mods))::text, false); $$;
create function pg_temp.tenta(sql text) returns text language plpgsql as $$
declare n int;
begin execute sql; get diagnostics n = row_count; return 'ok ' || n; exception when others then return 'recusado: ' || sqlerrm; end $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not c then raise exception 'FALHOU: %', m; end if; raise notice 'ok: %', m; end $$;
create function pg_temp.n(col text) returns int language sql as $$ select count(*)::int from public.docs where colecao = col $$;

set role authenticated;

-- ===== quem tem a marca (sem a aba Fretes) =====
select pg_temp.como('equipe', 'escritorio:cad-a');
select pg_temp.ok(pg_temp.n('transportadoras') = 1, 'com a marca: vê as transportadoras sem ter a aba Fretes');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('transportadoras', 't2', '{"nome":"Transportadora Dois"}')$$) = 'ok 1', 'inclui transportadora');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"telefone":"(19) 90000-0009"}' where colecao = 'transportadoras' and id = 't1'$$) = 'ok 1', 'edita transportadora');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'transportadoras' and id = 't2'$$) = 'ok 0', 'não apaga transportadora');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('motoristas', 'm3', '{"nome":"Motorista Três","veiculoTipo":"truck","capacidadePaletes":16}')$$) = 'ok 1', 'inclui motorista');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"transportadoraId":"t1"}' where colecao = 'motoristas' and id = 'm3'$$) = 'ok 1', 'edita motorista (liga à transportadora)');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'motoristas' and id = 'm3'$$) = 'ok 0', 'não apaga motorista');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('fretes', 'f1', '{"valor":1}')$$) like 'recusado%', 'a marca não abre os fretes');

-- com o login "só inclui" e "só visualiza", a marca continua valendo para incluir e editar
select pg_temp.como('equipe', 'escritorio:cad-a', true, false);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"telefone":"(19) 90000-0002"}' where colecao = 'motoristas' and id = 'm2'$$) = 'ok 1', 'só inclui + marca: edita motorista');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"dono":"Fulano"}' where colecao = 'transportadoras' and id = 't1'$$) = 'ok 1', 'só inclui + marca: edita transportadora');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'motoristas' and id = 'm2'$$) = 'ok 0', 'só inclui + marca: não apaga');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"x":1}' where colecao = 'equipe' and id = 'sem-b'$$) = 'ok 0', 'só inclui: o resto continua sem alterar');
select pg_temp.como('equipe', 'escritorio:cad-a', false, true);
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('motoristas', 'm4', '{"nome":"Motorista Quatro"}')$$) = 'ok 1', 'só visualiza + marca: inclui motorista');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('salas', 's1', '{}')$$) like 'recusado%', 'só visualiza: o resto continua sem incluir');

-- ===== sem a marca =====
select pg_temp.como('equipe', 'escritorio:sem-b');
select pg_temp.ok(pg_temp.n('transportadoras') = 0, 'sem a marca e sem Fretes: não vê as transportadoras');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('motoristas', 'm5', '{"nome":"Motorista Cinco"}')$$) like 'recusado%', 'sem a marca: não inclui motorista');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"telefone":"x"}' where colecao = 'motoristas' and id = 'm1'$$) = 'ok 0', 'sem a marca: não edita motorista');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'motoristas' and id = 'm1'$$) = 'ok 0', 'sem a marca: não apaga motorista (antes apagava pelo banco)');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('transportadoras', 't3', '{"nome":"T3"}')$$) like 'recusado%', 'sem a marca: não inclui transportadora');
select pg_temp.ok(pg_temp.n('motoristas') = 4, 'continua vendo os motoristas (para lançar as cargas)');
-- marca false e a aba Fretes: lê as transportadoras, mas não grava (como antes)
select pg_temp.como('equipe', 'escritorio:fretes-c', false, false, array['abas', 'aba:fretes']);
select pg_temp.ok(pg_temp.n('transportadoras') = 2, 'com a aba Fretes: vê as transportadoras');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"dono":"x"}' where colecao = 'transportadoras' and id = 't1'$$) = 'ok 0', 'com a aba Fretes e sem a marca: não edita transportadora');
-- quem não é do escritório não usa a marca, mesmo com um id de cadastro com a marca
select pg_temp.como('setor', 'setor:cad-a');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('motoristas', 'm6', '{"nome":"Motorista Seis"}')$$) like 'recusado%', 'setor: não inclui motorista');

-- ===== senha mestre =====
select pg_temp.como('mestre', 'mestre');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'motoristas' and id = 'm4'$$) = 'ok 1', 'senha mestre apaga motorista');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'transportadoras' and id = 't2'$$) = 'ok 1', 'senha mestre apaga transportadora');
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('motoristas', 'm7', '{"nome":"Motorista Sete"}')$$) = 'ok 1', 'senha mestre inclui motorista');
reset role;
\echo 'TUDO OK'
