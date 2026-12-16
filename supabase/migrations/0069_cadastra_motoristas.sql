-- 0069 · Motoristas e transportadoras: quem tem a marca "Cadastra motoristas e transportadoras" inclui e edita (16/12/2026)
--
-- Pedido do Nicolas: liberar a Angélica e a Jessica para cadastrar motoristas e transportadoras. No perfil
-- (Cadastros › Equipe e Painel de permissões, grupo Cargas) fica a marca "cadastraMotoristas"; quem tem a marca vê
-- na aba Cargas o botão "Motoristas e transportadoras" e inclui e edita os dois cadastros.
--   · transportadoras: antes só a senha mestre gravava (0042); agora quem tem a marca também lê, inclui e edita.
--   · motoristas: antes qualquer acesso do escritório gravava e apagava pelo banco (o app só deixava em Cadastros);
--     agora incluir e alterar é da senha mestre e de quem tem a marca (o motorista continua só com o dele: 0038), e
--     apagar é só da senha mestre.
--   · a marca vale mesmo com o login "só inclui" ou "só visualiza" (como as marcas da 0068); apagar, não.
-- A senha do motorista para entrar no app continua só com a senha mestre (função "acesso").

create or replace function public.cad_motoristas_0069()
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
  return m is not null and (m -> 'cadastraMotoristas') = 'true'::jsonb;
end $$;
revoke execute on function public.cad_motoristas_0069() from public, anon;
grant execute on function public.cad_motoristas_0069() to authenticated;

-- transportadoras (0042): lê, inclui e altera também quem tem a marca; apagar continua só a senha mestre
alter policy fretes_le_0042 on public.docs
  using ((not public.colecao_fretes_0042(colecao))
         or (select public.ve_aba_marcada_0042('fretes'))
         or (colecao = 'transportadoras' and (select public.cad_motoristas_0069())));
alter policy fretes_grava_0042 on public.docs
  with check ((not public.colecao_fretes_0042(colecao))
              or (select public.papel_atual()) = 'mestre'
              or (colecao <> 'transportadoras' and (select public.grava_aba_marcada_0042('fretes')))
              or (colecao = 'transportadoras' and (select public.cad_motoristas_0069())));
alter policy fretes_altera_0042 on public.docs
  using ((not public.colecao_fretes_0042(colecao))
         or (select public.papel_atual()) = 'mestre'
         or (colecao <> 'transportadoras' and (select public.grava_aba_marcada_0042('fretes')))
         or (colecao = 'transportadoras' and (select public.cad_motoristas_0069())))
  with check ((not public.colecao_fretes_0042(colecao))
              or (select public.papel_atual()) = 'mestre'
              or (colecao <> 'transportadoras' and (select public.grava_aba_marcada_0042('fretes')))
              or (colecao = 'transportadoras' and (select public.cad_motoristas_0069())));

-- motoristas: incluir e alterar só a senha mestre, quem tem a marca e o próprio motorista (o dele, 0038); apagar só a senha mestre
drop policy if exists motoristas_grava_0069 on public.docs;
create policy motoristas_grava_0069 on public.docs as restrictive for insert to authenticated
  with check (colecao <> 'motoristas'
              or (select public.papel_atual()) in ('mestre', 'motorista')
              or (select public.cad_motoristas_0069()));
drop policy if exists motoristas_altera_0069 on public.docs;
create policy motoristas_altera_0069 on public.docs as restrictive for update to authenticated
  using (colecao <> 'motoristas'
         or (select public.papel_atual()) in ('mestre', 'motorista')
         or (select public.cad_motoristas_0069()))
  with check (colecao <> 'motoristas'
              or (select public.papel_atual()) in ('mestre', 'motorista')
              or (select public.cad_motoristas_0069()));
drop policy if exists motoristas_apaga_0069 on public.docs;
create policy motoristas_apaga_0069 on public.docs as restrictive for delete to authenticated
  using (colecao <> 'motoristas' or (select public.papel_atual()) = 'mestre');

-- "só inclui" e "só visualiza" no login: a marca vale para incluir e alterar motoristas e transportadoras
-- (as exceções da 0045, 0058, 0066 e 0068 continuam iguais)
alter policy "so_inclui_nao_altera_0014" on public.docs
  using (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data))
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')))
         or (colecao in ('motoristas', 'transportadoras') and (select public.cad_motoristas_0069())))
  with check (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data))
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')))
         or (colecao in ('motoristas', 'transportadoras') and (select public.cad_motoristas_0069())));
alter policy so_ver_nao_grava_0021 on public.docs
  with check (not (select public.so_ver())
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')))
         or (colecao in ('motoristas', 'transportadoras') and (select public.cad_motoristas_0069())));
alter policy so_ver_nao_altera_0021 on public.docs
  using (not (select public.so_ver())
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')))
         or (colecao in ('motoristas', 'transportadoras') and (select public.cad_motoristas_0069())))
  with check (not (select public.so_ver())
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')))
         or (colecao in ('motoristas', 'transportadoras') and (select public.cad_motoristas_0069())));
