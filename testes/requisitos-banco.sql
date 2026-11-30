-- LEVÍSSIMA · teste da 0066: o que falta na simulação mínima (turnos-banco.sql + permissoes-banco.sql) — aba
-- Qualidade, "só inclui", sem acento e as regras da 0051 para a lista de requisitos (qualidade-doc-config).
create or replace function public.ve_aba_0033(p_aba text) returns boolean language sql stable set search_path = public, pg_temp as $$
  select public.papel_atual() = 'mestre'
      or (public.papel_atual() = 'equipe'
          and (not coalesce((auth.jwt() -> 'app_metadata' -> 'modulos') ? 'abas', false)
               or coalesce((auth.jwt() -> 'app_metadata' -> 'modulos') ? ('aba:' || p_aba), false))); $$;
create or replace function public.sem_acento_0009(t text) returns text language sql immutable set search_path = public, pg_temp
as $$ select lower(regexp_replace(btrim(translate(coalesce(t, ''), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc')), '\s+', ' ', 'g')); $$;
create policy "so_inclui_nao_altera_0014" on public.docs as restrictive for update to authenticated
  using (not (select public.so_inclui())) with check (not (select public.so_inclui()));
create or replace function public.qd_gestor_0051() returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := coalesce(public.ref_atual(), ''); m jsonb;
begin
  if coalesce(public.papel_atual(), '') = 'mestre' then return true; end if;
  if coalesce(public.papel_atual(), '') <> 'equipe' or r not like 'escritorio:%' then return false; end if;
  select data into m from public.docs where colecao = 'equipe' and id = substr(r, 12);
  return coalesce(m -> 'gestorDocumentos' = 'true'::jsonb, false);
end $$;
grant execute on function public.qd_gestor_0051() to authenticated;
create function public.colecao_documentos_0051(p_colecao text) returns boolean language sql immutable as $$ select p_colecao in ('qualidade-doc-config', 'qualidade-doc-treinamentos') $$;
create policy "qualidade_docs_novas_grava_0051" on public.docs as restrictive for insert to authenticated
  with check (not public.colecao_documentos_0051(colecao) or ((select public.ve_aba_0033('qualidade')) and not (select public.so_ver())
              and (colecao <> 'qualidade-doc-config' or (select public.qd_gestor_0051()))));
create policy "qualidade_docs_novas_altera_0051" on public.docs as restrictive for update to authenticated
  using (not public.colecao_documentos_0051(colecao) or ((select public.ve_aba_0033('qualidade')) and not (select public.so_ver())
         and ((colecao = 'qualidade-doc-config' and (select public.qd_gestor_0051())) or (select public.papel_atual()) = 'mestre')))
  with check (not public.colecao_documentos_0051(colecao) or ((select public.ve_aba_0033('qualidade')) and not (select public.so_ver())
         and ((colecao = 'qualidade-doc-config' and (select public.qd_gestor_0051())) or (select public.papel_atual()) = 'mestre')));
