-- LEVÍSSIMA · teste da 0068: Compras (quem autoriza cancela e desfaz a autorização com "só inclui"; número único dado
-- pelo banco e renumeração) e Matéria-prima por área (marcas "edita Fornecedores" e "edita Laudos").
-- Rodar: createdb t && psql -d t -f testes/turnos-banco.sql && psql -d t -f testes/permissoes-banco.sql
--        && psql -d t -f testes/compras-desfazer-sql.sql
\set ON_ERROR_STOP 1
-- o que a 0068 encontra no banco de verdade (0008, 0014, 0021, 0031, 0045, 0066)
create function public.chamado_visivel_0045(d jsonb) returns boolean language sql stable as $$ select false $$;
create function public.tarefa_visivel_0066(d jsonb) returns boolean language sql stable as $$ select false $$;
create function public.colecao_apaga_mestre_0008(p_colecao text) returns boolean language sql immutable as $$ select p_colecao in ('fornecedores', 'fornecedores-laudos') $$;
create policy "so_inclui_nao_altera_0014" on public.docs as restrictive for update to authenticated
  using (not (select public.so_inclui())) with check (not (select public.so_inclui()));
create policy "so_inclui_nao_apaga_0014" on public.docs as restrictive for delete to authenticated using (not (select public.so_inclui()));
create policy so_ver_nao_grava_0021 on public.docs as restrictive for insert to authenticated with check (not (select public.so_ver()));
create policy so_ver_nao_altera_0021 on public.docs as restrictive for update to authenticated using (not (select public.so_ver())) with check (not (select public.so_ver()));
create policy so_ver_nao_apaga_0021 on public.docs as restrictive for delete to authenticated using (not (select public.so_ver()));
create policy "mestre_apaga_0008" on public.docs as restrictive for delete to authenticated
  using (not public.colecao_apaga_mestre_0008(colecao) or (select public.papel_atual()) = 'mestre');
create schema if not exists storage;
create table storage.objects (bucket_id text not null, name text not null, primary key (bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select, insert, delete on storage.objects to authenticated;
create policy le on storage.objects for select to authenticated using (true);
create policy "fornecedores-laudos: mestre apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fornecedores-laudos' and (select public.papel_atual()) = 'mestre');
create policy "so-inclui: nao apaga" on storage.objects as restrictive for delete to authenticated
  using (not (select public.so_inclui()) or (bucket_id in ('modulos-fotos', 'modulos-docs') and (select public.papel_atual()) <> 'mestre'));
-- Compras: o mesmo começo de compras-revisao-sql.sql
create function public.sem_acento_0009(t text) returns text language sql immutable as $f$ select lower(regexp_replace(btrim(translate(coalesce(t, ''), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc')), '\s+', ' ', 'g')); $f$;
create function public.oc_funcoes_0046(m jsonb) returns text[] language sql immutable as $f$
  select array_remove(array[
    case when coalesce(m ->> 'cargo', '') in ('diretor', 'gerente', 'coordenador', 'supervisor', 'executiva', 'analista', 'assistente', 'lider', 'operador', 'outro') then m ->> 'cargo' else 'sem-cargo' end,
    case when m -> 'coordenador' = 'true'::jsonb then 'marca:coordenador' end,
    case when m -> 'compras' = 'true'::jsonb then 'marca:compras' end,
    case when m -> 'aprovaCompra' = 'true'::jsonb then 'marca:aprovaCompra' end], null) $f$;
create function public.oc_pode_etapa_0046(m jsonb, p_etapa text) returns boolean language plpgsql stable as $f$
declare cfg jsonb; lista text[];
begin
  if m is null then return false; end if;
  select data -> 'etapas' -> p_etapa into cfg from public.docs where colecao = 'compras-config' and id = 'permissoes';
  select coalesce(array_agg(x), '{}') into lista from jsonb_array_elements_text(coalesce(cfg, '[]')) as x;
  return public.oc_funcoes_0046(m) && lista;
end $f$;
create function public.chat_pode_0019() returns boolean language sql stable as $$ select public.papel_atual() in ('mestre', 'equipe') and public.ref_atual() <> '' $$;
create table public.preferencias (dono text primary key, dados jsonb not null default '{}'::jsonb, atualizado_em timestamptz not null default now());
insert into public.docs (colecao, id, data) values
 ('compras-config', 'permissoes', '{"etapas":{"coord":["gerente","coordenador","supervisor","marca:coordenador"],"cotacao":["marca:compras"],"aprovacao":["diretor","marca:aprovaCompra"]}}'),
 ('equipe', 'gerente-q', '{"nome":"Gerente Q","cargo":"gerente","area":"Qualidade","setores":""}'),
 ('equipe', 'analista-q', '{"nome":"Analista Q","cargo":"analista","area":"Qualidade"}'),
 ('equipe', 'analista-p', '{"nome":"Analista P","cargo":"analista","area":"Produção"}'),
 ('equipe', 'compras-a', '{"nome":"Compras A","cargo":"assistente","area":"Compras","compras":true}'),
 ('equipe', 'mp-ana', '{"nome":"Ana MP","cargo":"analista","area":"Qualidade","mpEditaForn":true,"mpEditaLaudos":true}'),
 ('equipe', 'mp-val', '{"nome":"Val MP","cargo":"analista","area":"Qualidade"}'),
 ('equipe', 'mp-so-forn', '{"nome":"Só forn","cargo":"analista","area":"Qualidade","mpEditaForn":true}');
-- ordens: números repetidos (cada pessoa contava as que via)
insert into public.docs (colecao, id, data) values
 ('compras-ordens', 'c1', '{"numero":1,"criadoEm":"2026-10-01T10:00:00Z","status":"cotacao","setor":"Qualidade","pedido":{"id":"analista-q","ref":"escritorio:analista-q"},"coord":{"id":"gerente-q","nome":"Gerente Q","decisao":"aprovado"},"itens":[{"q":1}]}'),
 ('compras-ordens', 'c2', '{"numero":1,"criadoEm":"2026-10-02T10:00:00Z","status":"cotacao","setor":"Qualidade","pedido":{"id":"analista-q","ref":"escritorio:analista-q"},"coord":{"id":"gerente-q","decisao":"aprovado"},"cotacao":{"nome":"Compras A"}}'),
 ('compras-ordens', 'c3', '{"numero":2,"criadoEm":"2026-10-03T10:00:00Z","status":"cotacao","setor":"Qualidade","pedido":{"id":"analista-q","ref":"escritorio:analista-q"},"coord":{"id":"gerente-q","decisao":"aprovado","automatica":true}}'),
 ('compras-ordens', 'c4', '{"numero":1,"criadoEm":"2026-09-30T10:00:00Z","status":"compra","setor":"Qualidade","pedido":{"id":"analista-q","ref":"escritorio:analista-q"},"coord":{"id":"gerente-q"}}'),
 ('compras-ordens', 'c5', '{"numero":3,"criadoEm":"2026-10-05T10:00:00Z","status":"aprovacao","setor":"Produção","pedido":{"id":"analista-p","ref":"escritorio:analista-p"},"coord":{"id":"outro"}}'),
 ('compras-ordens', 'c6', '{"numero":2,"criadoEm":"2026-10-06T10:00:00Z","status":"cotacao","setor":"Qualidade","pedido":{"id":"analista-q","ref":"escritorio:analista-q"},"coord":{"id":"gerente-q","decisao":"aprovado"}}');
\i supabase/migrations/0063_compras_ve_so_o_setor.sql
\i supabase/migrations/0059_compras_dono_cancela_edita.sql
\i supabase/migrations/0065_compras_quem_autoriza_altera_novidades.sql
create trigger docs_oc_so_inclui_0058 before update on public.docs for each row when (new.colecao = 'compras-ordens') execute function public.oc_so_inclui_0058();
\i supabase/migrations/0068_compras_desfazer_numero_mp_areas.sql
\i supabase/migrations/0068_compras_desfazer_numero_mp_areas.sql

create function pg_temp.como(p text, r text, si boolean default false, sv boolean default false) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('app_metadata', json_build_object('papel', p, 'ref', r, 'so_inclui', si, 'so_ver', sv))::text, false); $$;
create function pg_temp.tenta(sql text) returns text language plpgsql as $$
declare n int;
begin execute sql; get diagnostics n = row_count; return 'ok ' || n; exception when others then return 'recusado: ' || sqlerrm; end $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not c then raise exception 'FALHOU: %', m; end if; raise notice 'ok: %', m; end $$;
create function pg_temp.oc(p_id text) returns jsonb language sql as $$ select data from public.docs where colecao = 'compras-ordens' and id = p_id $$;

-- ===== renumeração (feita duas vezes: a segunda não muda nada) =====
select pg_temp.ok((select string_agg(id || '=' || (data ->> 'numero'), ',' order by data ->> 'criadoEm') from public.docs where colecao = 'compras-ordens') = 'c4=1,c1=2,c2=3,c3=4,c5=5,c6=6', 'renumeradas pela data do pedido');
select pg_temp.ok(pg_temp.oc('c1') ->> 'numeroAntigo' = '1' and pg_temp.oc('c3') ->> 'numeroAntigo' = '2' and not (pg_temp.oc('c4') ? 'numeroAntigo'), 'o número antigo fica guardado (quem já tinha o número certo não muda)');

set role authenticated;
-- ===== número de uma ordem nova: o banco dá o próximo =====
select pg_temp.como('equipe', 'escritorio:analista-q', true);
select public.doc_gravar('compras-ordens', 'n1', '{"numero":1,"status":"pedido","setor":"Qualidade","pedido":{"id":"analista-q","ref":"escritorio:analista-q"}}'::jsonb);
select pg_temp.como('equipe', 'escritorio:analista-p');
select public.doc_gravar('compras-ordens', 'n2', '{"numero":1,"status":"pedido","setor":"Produção","pedido":{"id":"analista-p","ref":"escritorio:analista-p"}}'::jsonb);
select public.doc_gravar('compras-ordens', 'n2', '{"numero":99,"status":"pedido","setor":"Produção","pedido":{"id":"analista-p","ref":"escritorio:analista-p"}}'::jsonb, true);
select pg_temp.tenta($$update public.docs set data = data || '{"numero":50}' where colecao = 'compras-ordens' and id = 'n2'$$);
reset role;
select pg_temp.ok(pg_temp.oc('n1') ->> 'numero' = '7' and pg_temp.oc('n2') ->> 'numero' = '8', 'ordens novas: 7 e 8 (não o 1 que o app mandou)');
select pg_temp.ok(pg_temp.oc('n2') ->> 'numero' = '8', 'gravar de novo ou alterar não muda o número');

set role authenticated;
-- ===== cancelar com "só inclui" =====
select pg_temp.como('equipe', 'escritorio:analista-p', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cancelada","cancelamento":{"motivo":"não sou do setor"}}' where colecao = 'compras-ordens' and id = 'c1'$$) like 'recusado%', 'quem não autoriza o setor não cancela');
select pg_temp.como('equipe', 'escritorio:gerente-q', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cancelada","cancelamento":{"motivo":""}}' where colecao = 'compras-ordens' and id = 'c1'$$) like 'recusado: Escreva o motivo%', 'sem motivo: recusado');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cancelada","cancelamento":{"motivo":"errado"},"itens":[{"q":5}]}' where colecao = 'compras-ordens' and id = 'c1'$$) like 'recusado%', 'cancelar mudando os itens: recusado');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cancelada","cancelamento":{"motivo":"já aprovada"}}' where colecao = 'compras-ordens' and id = 'c4'$$) like 'recusado%', 'depois da aprovação da diretoria (compra): recusado');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cancelada","cancelamento":{"motivo":"vamos fazer de novo"},"canceladaEm":"2026-12-02","canceladaPor":"Gerente Q","atualizadoEm":"x"}' where colecao = 'compras-ordens' and id = 'c6'$$) = 'ok 1', 'a gerente do setor cancela a OC autorizada (em cotação) com o motivo');
select pg_temp.como('equipe', 'escritorio:compras-a', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cancelada","cancelamento":{"motivo":"compras cancela"}}' where colecao = 'compras-ordens' and id = 'c5'$$) = 'ok 1', 'Compras cancela na aprovação da diretoria');

-- ===== desfazer a autorização com "só inclui" =====
select pg_temp.como('equipe', 'escritorio:analista-p', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"pedido","coord":null,"autorizacaoDesfeita":{"motivo":"não sou do setor"}}' where colecao = 'compras-ordens' and id = 'c1'$$) like 'recusado%', 'quem não autoriza não desfaz');
select pg_temp.como('equipe', 'escritorio:gerente-q', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"pedido","coord":null,"autorizacaoDesfeita":{"motivo":"x"}}' where colecao = 'compras-ordens' and id = 'c1'$$) like 'recusado: Escreva o motivo%', 'desfazer sem motivo: recusado');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"pedido","coord":null,"autorizacaoDesfeita":{"motivo":"cotação já lançada"}}' where colecao = 'compras-ordens' and id = 'c2'$$) like 'recusado%', 'com a cotação lançada: recusado');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"pedido","coord":null,"autorizacaoDesfeita":{"motivo":"automática"}}' where colecao = 'compras-ordens' and id = 'c3'$$) like 'recusado%', 'autorização automática (gestão): recusado');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"pedido","coord":null,"autorizacaoDesfeita":{"motivo":"quantidade errada"},"itens":[{"q":2}]}' where colecao = 'compras-ordens' and id = 'c1'$$) like 'recusado%', 'desfazer e mudar os itens junto: recusado');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"pedido","coord":null,"autorizacaoDesfeita":{"motivo":"quantidade errada"},"desfeitas":[{"motivo":"quantidade errada"}],"atualizadoEm":"x"}' where colecao = 'compras-ordens' and id = 'c1'$$) = 'ok 1', 'a gerente do setor desfaz a autorização com o motivo');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"itens":[{"q":2}],"edicao":{"motivo":"duas unidades"}}' where colecao = 'compras-ordens' and id = 'c1'$$) = 'ok 1', 'depois de desfazer, ela edita o pedido (0065)');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"cotacao","coord":{"id":"gerente-q","decisao":"aprovado"}}' where colecao = 'compras-ordens' and id = 'c1'$$) = 'ok 1', 'e autoriza de novo');
select pg_temp.como('equipe', 'escritorio:compras-a', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"status":"aprovacao","cotacao":{"nome":"Compras A"}}' where colecao = 'compras-ordens' and id = 'c1'$$) = 'ok 1', 'assinar a etapa continua valendo (0058)');
reset role;
select pg_temp.ok(pg_temp.oc('c1') -> 'itens' = '[{"q":2}]' and pg_temp.oc('c1') ->> 'status' = 'aprovacao' and pg_temp.oc('c6') ->> 'status' = 'cancelada' and pg_temp.oc('c5') ->> 'status' = 'cancelada', 'estado final das ordens');

-- ===== Matéria-prima por área =====
insert into public.docs (colecao, id, data) values
 ('fornecedores', 'f1', '{"nome":"Fornecedor 1"}'),
 ('fornecedores-laudos', 'l1', '{"fornecedorId":"f1","validade":"2027-01-01"}'),
 ('fornecedores-laudos', 'l2', '{"fornecedorId":"f1","validade":"2027-01-01"}'),
 ('fornecedores-laudos', 'l3', '{"fornecedorId":"f1","validade":"2027-01-01"}');
insert into storage.objects values ('fornecedores-laudos', 'f1/l1.pdf'), ('fornecedores-laudos', 'f1/l2.pdf'), ('outro-bucket', 'x.pdf');
set role authenticated;
-- sem a marca, com "só inclui": não altera fornecedor nem apaga laudo
select pg_temp.como('equipe', 'escritorio:mp-val', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"nome":"Val mudou"}' where colecao = 'fornecedores' and id = 'f1'$$) = 'ok 0', 'sem a marca ("só inclui"): não altera o fornecedor');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'fornecedores-laudos' and id = 'l1'$$) = 'ok 0', 'sem a marca: não apaga o laudo');
select pg_temp.ok(pg_temp.tenta($$delete from storage.objects where bucket_id = 'fornecedores-laudos' and name = 'f1/l1.pdf'$$) = 'ok 0', 'sem a marca: não apaga o arquivo do laudo');
-- com a marca ("só inclui" no login)
select pg_temp.como('equipe', 'escritorio:mp-ana', true);
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"nome":"Fornecedor Um"}' where colecao = 'fornecedores' and id = 'f1'$$) = 'ok 1', 'com a marca: altera o fornecedor');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"validade":"2027-06-01"}' where colecao = 'fornecedores-laudos' and id = 'l1'$$) = 'ok 1', 'com a marca: corrige o laudo');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'fornecedores-laudos' and id = 'l1'$$) = 'ok 1', 'com a marca: apaga o laudo');
select pg_temp.ok(pg_temp.tenta($$delete from storage.objects where bucket_id = 'fornecedores-laudos' and name = 'f1/l1.pdf'$$) = 'ok 1', 'com a marca: apaga o arquivo do laudo');
select pg_temp.ok(pg_temp.tenta($$delete from storage.objects where bucket_id = 'outro-bucket'$$) = 'ok 0', 'a marca não vale em outro bucket');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'fornecedores' and id = 'f1'$$) = 'ok 0', 'fornecedor não se apaga (só desativa)');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"x":1}' where colecao = 'compras-config'$$) = 'ok 0', 'a marca não libera outras coleções');
-- só a marca de fornecedores: não apaga laudo
select pg_temp.como('equipe', 'escritorio:mp-so-forn', true);
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'fornecedores-laudos' and id = 'l2'$$) = 'ok 0', 'só "edita Fornecedores": não apaga laudo');
-- "só visualiza" no login (todas as abas)
select pg_temp.como('equipe', 'escritorio:mp-val', false, true);
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('fornecedores-laudos', 'l9', '{}')$$) like 'recusado%', 'só visualiza sem a marca: não inclui laudo');
select pg_temp.como('equipe', 'escritorio:mp-ana', false, true);
select pg_temp.ok(pg_temp.tenta($$insert into public.docs (colecao, id, data) values ('fornecedores-laudos', 'l9', '{}')$$) = 'ok 1', 'só visualiza com a marca: inclui laudo');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'fornecedores-laudos' and id = 'l9'$$) = 'ok 1', 'só visualiza com a marca: apaga laudo');
-- edita (sem "só inclui") sem a marca: corrige, mas apagar laudo continua da senha mestre
select pg_temp.como('equipe', 'escritorio:mp-val');
select pg_temp.ok(pg_temp.tenta($$update public.docs set data = data || '{"lote":"A"}' where colecao = 'fornecedores-laudos' and id = 'l2'$$) = 'ok 1', 'edita sem a marca: corrige laudo');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'fornecedores-laudos' and id = 'l2'$$) = 'ok 0', 'edita sem a marca: não apaga laudo');
-- senha mestre: apaga como antes
select pg_temp.como('mestre', 'mestre');
select pg_temp.ok(pg_temp.tenta($$delete from public.docs where colecao = 'fornecedores-laudos' and id = 'l2'$$) = 'ok 1', 'a senha mestre apaga laudo');
select pg_temp.ok(pg_temp.tenta($$delete from storage.objects where bucket_id = 'fornecedores-laudos' and name = 'f1/l2.pdf'$$) = 'ok 1', 'a senha mestre apaga o arquivo');
reset role;
select 'TUDO OK' as resultado;
