-- LEVÍSSIMA · 0066 (30/11/2026): Qualidade › Documentos — incluir requisitos normativos no próprio formulário.
--
-- Até aqui a lista de requisitos normativos (qualidade-doc-config/config, campo normas) só era gravada por quem revisa e
-- aprova documentos (0051), numa caixa de texto separada, com até 60 itens. Agora quem elabora documentos (aba Qualidade,
-- sem "só visualiza") inclui referências novas direto no formulário do documento, pela função qd_normas_incluir_0066:
--   * só acrescenta no fim da lista: não tira, não troca e não muda a ordem (isso continua com quem revisa e aprova);
--   * vale também para o acesso "só inclui" (a regra so_inclui_nao_altera_0014 barraria a gravação direta do config);
--   * cada referência com 2 a 120 letras (espaços repetidos viram um), até 50 por vez e 300 na lista;
--   * repetida (sem diferença de maiúsculas, acentos e espaços) não entra de novo;
--   * sem lista gravada ainda, começa pela lista que o app mostra (p_base: a lista padrão do app);
--   * grava quem incluiu e quando (ultimaInclusao) e devolve a lista inteira.
-- As regras das coleções da 0051 não mudam.

create or replace function public.qd_normas_incluir_0066(p_normas text[], p_base text[] default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  papel text := coalesce(public.papel_atual(), '');
  mods jsonb := coalesce(auth.jwt() -> 'app_metadata' -> 'modulos', '[]'::jsonb);
  atual jsonb;
  lista jsonb := '[]'::jsonb;
  n text;
  incluidas int := 0;
begin
  if not (papel = 'mestre'
          or (papel = 'equipe' and public.ve_aba_0033('qualidade') and not public.so_ver() and not (mods ? 'ver:qualidade'))) then
    raise exception 'documentos: só quem elabora documentos da qualidade inclui requisitos' using errcode = '42501';
  end if;
  if coalesce(array_length(p_normas, 1), 0) = 0 then
    raise exception 'documentos: escreva o requisito para incluir' using errcode = '22023';
  end if;
  if array_length(p_normas, 1) > 50 then
    raise exception 'documentos: no máximo 50 requisitos de uma vez' using errcode = '22023';
  end if;

  select data into atual from public.docs where colecao = 'qualidade-doc-config' and id = 'config' for update;
  if atual is not null and jsonb_typeof(atual -> 'normas') = 'array' then lista := atual -> 'normas'; end if;

  -- sem lista gravada: começa pela que o app mostra (a lista padrão)
  if jsonb_array_length(lista) = 0 then
    foreach n in array coalesce(p_base, '{}'::text[]) loop
      n := btrim(regexp_replace(coalesce(n, ''), '\s+', ' ', 'g'));
      if length(n) between 2 and 120 and jsonb_array_length(lista) < 300
         and not exists (select 1 from jsonb_array_elements_text(lista) x where public.sem_acento_0009(x) = public.sem_acento_0009(n)) then
        lista := lista || to_jsonb(n);
      end if;
    end loop;
  end if;

  foreach n in array p_normas loop
    n := btrim(regexp_replace(coalesce(n, ''), '\s+', ' ', 'g'));
    if length(n) < 2 or length(n) > 120 then
      raise exception 'documentos: cada requisito precisa ter de 2 a 120 letras' using errcode = '22023';
    end if;
    if not exists (select 1 from jsonb_array_elements_text(lista) x where public.sem_acento_0009(x) = public.sem_acento_0009(n)) then
      if jsonb_array_length(lista) >= 300 then
        raise exception 'documentos: a lista chegou a 300 requisitos; quem revisa e aprova documentos tira os que não usam' using errcode = '22023';
      end if;
      lista := lista || to_jsonb(n);
      incluidas := incluidas + 1;
    end if;
  end loop;

  if incluidas = 0 and atual is not null and jsonb_typeof(atual -> 'normas') = 'array' and jsonb_array_length(atual -> 'normas') > 0 then
    return lista; -- nada novo: não grava
  end if;

  insert into public.docs (colecao, id, data, atualizado_em)
  values ('qualidade-doc-config', 'config',
          coalesce(atual, '{}'::jsonb) || jsonb_build_object('normas', lista,
            'ultimaInclusao', jsonb_build_object('ref', public.ref_atual(), 'em', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'quantas', incluidas)),
          now())
  on conflict (colecao, id) do update set data = excluded.data, atualizado_em = excluded.atualizado_em;
  return lista;
end $$;
revoke execute on function public.qd_normas_incluir_0066(text[], text[]) from public, anon;
grant execute on function public.qd_normas_incluir_0066(text[], text[]) to authenticated;
