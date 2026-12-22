-- 0072 · Fretes: as viagens das fontes (Produções externas) com o motorista entram em "Fretes a pagar" (22/12/2026)
--
-- Pedido do Nicolas: na produção na fonte e na transferência para a nossa unidade, quem lança (Thiago) escolhe o
-- motorista da viagem; a viagem vai para os fretes a pagar do motorista, com o valor da tabela de fretes para a cidade
-- da fonte (Atibaia: a linha ATIBAIA), pelo veículo dele, no mesmo fluxo das outras viagens (a confirmar, aprovar,
-- pagar). O app grava no lançamento (prodext-movs) freteiro = { id, nome }, placa e paletesViagem.
-- A aba Fretes é de quem não vê Produções externas (financeiro): aqui ela passa a LER, de prodext-movs, só os
-- lançamentos de produção e de transferência que têm motorista (nada das cobranças, laudos, ajustes, contagens, CD).
-- Gravar e apagar continuam como antes (prodext_pode_0048; apagar só a senha mestre, prodext_apaga_0048): a regra
-- "prodext_0048" vale para tudo, e só a leitura (using) ganha a exceção; o with check fica igual.

create or replace function public.viagem_fonte_0072(p_colecao text, p_data jsonb)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_colecao = 'prodext-movs'
     and coalesce(p_data ->> 'tipo', '') in ('producao', 'transferencia')
     and jsonb_typeof(p_data -> 'freteiro') = 'object';
$$;
revoke execute on function public.viagem_fonte_0072(text, jsonb) from public, anon;
grant execute on function public.viagem_fonte_0072(text, jsonb) to authenticated;

alter policy "prodext_0048" on public.docs
  using (not public.colecao_prodext_0048(colecao) or (select public.prodext_pode_0048())
         or (public.viagem_fonte_0072(colecao, data) and (select public.ve_aba_marcada_0042('fretes'))))
  with check (not public.colecao_prodext_0048(colecao) or (select public.prodext_pode_0048()));
