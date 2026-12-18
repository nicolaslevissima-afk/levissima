-- 0070 · Produções externas: quem tem a marca "corrige e cancela os lançamentos que fez" cancela e corrige os
-- PRÓPRIOS lançamentos mesmo com o acesso "só inclui" (18/12/2026)
--
-- Pedido do Nicolas: liberar o Thiago para editar ou cancelar lançamentos na aba Produções externas, sempre com o
-- motivo escrito e registrado. No perfil (Cadastros › Equipe e Painel de permissões) fica a marca "pxCorrigeLanc".
-- O app grava assim (nada é apagado):
--   · cancelar: o lançamento continua lá com cancelado = true, motivoCancel, canceladoPor, canceladoPorRef e canceladoEm;
--   · corrigir: o original fica cancelado do mesmo jeito, com corrigidoPor = id do novo, e o novo entra com
--     corrige = { id do original, data, por, motivo, em }; os dois numa gravação só (docs_lote).
-- O login do Thiago é "só inclui" (todas as abas dele só incluem ou só veem), e o "só inclui" não deixa alterar nada
-- (so_inclui_nao_altera_0014). Aqui entra a exceção: em prodext-movs, quem tem a marca altera um lançamento que É DELE
-- (porRef = a sua ref), que ainda não está cancelado, e só para deixá-lo cancelado (o novo, da correção, é inclusão).
-- Apagar continua proibido (prodext_apaga_0048: só a senha mestre). Quem já edita a aba continua como antes.

create or replace function public.px_corrige_0070()
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  r text := coalesce(public.ref_atual(), '');
  m jsonb;
begin
  if coalesce(public.papel_atual(), '') <> 'equipe' or r not like 'escritorio:%' then return false; end if;
  select data into m from public.docs where colecao = 'equipe' and id = substr(r, 12);
  return coalesce((m -> 'pxCorrigeLanc') = 'true'::jsonb and (m -> 'veProdExternas') = 'true'::jsonb, false);
end $$;
revoke execute on function public.px_corrige_0070() from public, anon;
grant execute on function public.px_corrige_0070() to authenticated;

-- "só inclui": as exceções de antes (0045, 0058, 0066, 0068, 0069) continuam iguais; entra a dos lançamentos
alter policy "so_inclui_nao_altera_0014" on public.docs
  using (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data))
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')))
         or (colecao in ('motoristas', 'transportadoras') and (select public.cad_motoristas_0069()))
         or (colecao = 'prodext-movs' and (select public.px_corrige_0070())
             and coalesce(data ->> 'porRef', '') = (select public.ref_atual())
             and coalesce(data ->> 'cancelado', '') <> 'true'))
  with check (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data))
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')))
         or (colecao in ('motoristas', 'transportadoras') and (select public.cad_motoristas_0069()))
         or (colecao = 'prodext-movs' and (select public.px_corrige_0070())
             and coalesce(data ->> 'porRef', '') = (select public.ref_atual())
             and data ->> 'cancelado' = 'true'
             and length(btrim(coalesce(data ->> 'motivoCancel', ''))) >= 3));
