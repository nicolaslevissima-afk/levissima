-- 0071 · Manutenção das máquinas "só abre chamado" (18/12/2026)
--
-- Pedido do Nicolas: o Paulo, o Mauro e o Hernandes têm a Manutenção só para abrir chamado, sem ver o resto
-- (painel, kanban, preventiva, lubrificação, equipamentos, peças, ferramentas, relatórios, configurações).
-- No perfil (Cadastros › Equipe e Painel de permissões, grupo Módulos) fica a marca "manutSoChamado"; o módulo
-- Manutenção continua marcado no acesso (nível "usa"). Para quem tem a marca (e não gerencia o módulo), em
-- modulo_docs do módulo 'manutencao':
--   · lê só os equipamentos e a configuração (linhas, contador) e os chamados que ELE abriu (abertoPorId = o seu login);
--   · inclui só chamado em nome próprio, aberto (status 'aberto'), e atualiza só o contador do número do chamado;
--   · não altera nem apaga mais nada.
-- O módulo (manutencao-so-chamado.js) mostra só "Abrir chamado" e "Meus chamados"; a ponte pergunta a marca por
-- manut_so_chamado_0071().

create or replace function public.manut_so_chamado_0071()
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
  if coalesce((auth.jwt() -> 'app_metadata' -> 'modulos') ? 'manutencao:gerir', false) then return false; end if;
  select data into m from public.docs where colecao = 'equipe' and id = substr(r, 12);
  return coalesce((m -> 'manutSoChamado') = 'true'::jsonb, false);
end $$;
revoke execute on function public.manut_so_chamado_0071() from public, anon;
grant execute on function public.manut_so_chamado_0071() to authenticated;

drop policy if exists manut_so_chamado_le_0071 on public.modulo_docs;
create policy manut_so_chamado_le_0071 on public.modulo_docs as restrictive for select to authenticated
  using (modulo <> 'manutencao'
         or not (select public.manut_so_chamado_0071())
         or caminho in ('equipamentos', 'config')
         or (caminho = 'chamados' and coalesce(dados ->> 'abertoPorId', '') = (select auth.uid())::text));
drop policy if exists manut_so_chamado_grava_0071 on public.modulo_docs;
create policy manut_so_chamado_grava_0071 on public.modulo_docs as restrictive for insert to authenticated
  with check (modulo <> 'manutencao'
              or not (select public.manut_so_chamado_0071())
              or (caminho = 'chamados' and coalesce(dados ->> 'abertoPorId', '') = (select auth.uid())::text and coalesce(dados ->> 'status', '') = 'aberto')
              or (caminho = 'config' and id = 'contador'));
drop policy if exists manut_so_chamado_altera_0071 on public.modulo_docs;
create policy manut_so_chamado_altera_0071 on public.modulo_docs as restrictive for update to authenticated
  using (modulo <> 'manutencao' or not (select public.manut_so_chamado_0071()) or (caminho = 'config' and id = 'contador'))
  with check (modulo <> 'manutencao' or not (select public.manut_so_chamado_0071()) or (caminho = 'config' and id = 'contador'));
drop policy if exists manut_so_chamado_apaga_0071 on public.modulo_docs;
create policy manut_so_chamado_apaga_0071 on public.modulo_docs as restrictive for delete to authenticated
  using (modulo <> 'manutencao' or not (select public.manut_so_chamado_0071()));
