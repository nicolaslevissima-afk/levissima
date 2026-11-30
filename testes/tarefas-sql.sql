-- LEVÍSSIMA · teste da 0066 (tarefas): quem vê, número, quem distribuiu, o que cada um muda, "só inclui", apagar.
-- Rodar: createdb t && psql -d t -f testes/turnos-banco.sql && psql -d t -f testes/permissoes-banco.sql
--        && psql -d t -f testes/tarefas-sql.sql
\set ON_ERROR_STOP 1
create policy apaga_todos on public.docs for delete to authenticated using (true);
create function public.chamado_visivel_0045(d jsonb) returns boolean language sql stable as $$ select false $$;
create policy "so_inclui_nao_altera_0014" on public.docs as restrictive for update to authenticated
  using (not (select public.so_inclui())) with check (not (select public.so_inclui()));
insert into public.docs (colecao, id, data) values
  ('equipe', 'gestora', '{"nome":"Gestora","cargo":"gerente","area":"Qualidade"}'),
  ('equipe', 'val', '{"nome":"Val","cargo":"analista","area":"Qualidade"}'),
  ('equipe', 'outro', '{"nome":"Outro","cargo":"assistente","area":"Expedição"}'),
  ('equipe', 'dir', '{"nome":"Dir","cargo":"diretor","area":"Diretoria"}');
\i supabase/migrations/0067_tarefas.sql
\i supabase/migrations/0067_tarefas.sql
create function pg_temp.como(p text, r text, si boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('app_metadata', json_build_object('papel', p, 'ref', r, 'so_inclui', si))::text, false); $$;
create function pg_temp.tenta(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return 'recusado: ' || sqlerrm; end $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not c then raise exception 'FALHOU: %', m; end if; raise notice 'ok: %', m; end $$;

set role authenticated;
-- a gestora distribui para a Val (número e carimbo pelo banco)
select pg_temp.como('equipe', 'escritorio:gestora');
select public.doc_gravar('tarefas', 't1', '{"titulo":"Acompanhar a limpeza","para":{"id":"val","nome":"Val","ref":"escritorio:val"},"de":{"id":"gestora","nome":"Gestora","ref":"x"},"status":"concluida"}'::jsonb);
select public.doc_gravar('tarefas', 't2', '{"titulo":"Outra","para":{"id":"val","nome":"Val","ref":"escritorio:val"},"de":{"id":"gestora","nome":"Gestora"}}'::jsonb);
reset role;
select pg_temp.ok((select data ->> 'numero' from public.docs where id = 't1') = '1' and (select data ->> 'numero' from public.docs where id = 't2') = '2', 'número dado pelo banco (1, 2)');
select pg_temp.ok((select data -> 'de' ->> 'ref' from public.docs where id = 't1') = 'escritorio:gestora' and (select data ->> 'status' from public.docs where id = 't1') = 'aberta', 'quem distribuiu carimbado pelo login e começa aberta');
set role authenticated;
-- quem vê
select pg_temp.como('equipe', 'escritorio:val');
select pg_temp.ok((select count(*) from public.docs where colecao = 'tarefas') = 2, 'quem recebeu vê');
select pg_temp.como('equipe', 'escritorio:outro');
select pg_temp.ok((select count(*) from public.docs where colecao = 'tarefas') = 0, 'outra pessoa não vê');
select pg_temp.como('equipe', 'escritorio:dir');
select pg_temp.ok((select count(*) from public.docs where colecao = 'tarefas') = 2, 'o diretor vê');
select pg_temp.como('equipe', 'escritorio:outro');
select pg_temp.ok(pg_temp.tenta($$select public.doc_gravar('tarefas', 't9', '{"titulo":"x","para":{"id":"val"},"de":{"id":"gestora","ref":"escritorio:gestora"}}'::jsonb)$$) = 'ok', 'qualquer pessoa da equipe cria');
select pg_temp.ok((select data -> 'de' ->> 'ref' from public.docs where id = 't9') = 'escritorio:outro', 'quem cria fica carimbado (não finge ser outro)');
-- quem recebeu: lê, andamento, conclui; não mexe no texto, no prazo nem reabre
select pg_temp.como('equipe', 'escritorio:val', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"leitura":{"em":"2026-11-30"},"status":"andamento","andamento":[{"texto":"feito"}]}' where id = 't1'$$) = 'ok', 'quem recebeu (só inclui) lê e registra o andamento');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"titulo":"mudei"}' where id = 't1'$$) like 'recusado%', 'quem recebeu não muda o texto');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"concluida","conclusao":{"em":"2026-11-30"}}' where id = 't1'$$) = 'ok', 'quem recebeu conclui');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"andamento"}' where id = 't1'$$) like 'recusado%', 'quem recebeu não reabre');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"numero":99}' where id = 't2'$$) like 'recusado%', 'ninguém muda o número');
-- quem distribuiu: altera, reabre, cancela; não troca quem distribuiu
select pg_temp.como('equipe', 'escritorio:gestora', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"andamento","prazo":"2026-12-10","titulo":"Acompanhar a limpeza da linha 2"}' where id = 't1'$$) = 'ok', 'quem distribuiu (só inclui) altera e reabre');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = jsonb_set(data, '{de}', '{"ref":"escritorio:dir"}') where id = 't1'$$) like 'recusado%', 'não troca quem distribuiu');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cancelada","cancelamento":{"motivo":"não precisa"}}' where id = 't2'$$) = 'ok', 'quem distribuiu cancela');
select pg_temp.tenta($$delete from public.docs where id = 't2'$$);
select pg_temp.ok((select count(*) from public.docs where id = 't2') = 1, 'ninguém apaga (só a senha mestre)');
-- diretor vê mas não altera a tarefa dos outros
select pg_temp.como('equipe', 'escritorio:dir');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"titulo":"x"}' where id = 't1'$$) like 'recusado%', 'o diretor não altera a tarefa dos outros');
-- senha mestre altera e apaga
select pg_temp.como('mestre', 'mestre');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"titulo":"pela senha mestre"}' where id = 't9'$$) = 'ok', 'senha mestre altera');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where id = 't9'$$) = 'ok', 'senha mestre apaga (sem erro)');
select pg_temp.ok((select count(*) from public.docs where id = 't9') = 0, 'senha mestre apaga');
-- as outras coleções continuam com o "só inclui"
select pg_temp.como('equipe', 'escritorio:val', true);
select pg_temp.tenta($$update public.docs set data = data || '{"x":1}' where colecao = 'equipe' and id = 'val'$$);
select pg_temp.ok((select data ->> 'x' from public.docs where colecao = 'equipe' and id = 'val') is null, 'outras coleções: "só inclui" não altera');
reset role;
select 'TUDO OK' as resultado;
