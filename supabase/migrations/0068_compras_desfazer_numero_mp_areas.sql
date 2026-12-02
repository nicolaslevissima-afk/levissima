-- LEVÍSSIMA · 0068 (02/12/2026)
-- 1. Compras: com a aba Compras "só inclui", quem autoriza o pedido do setor (coordenador, supervisor ou gerente do setor,
--    o substituto de um gestor ausente hoje), quem assinou a autorização, Compras, quem aprova e a diretoria:
--    a) cancelam a ordem até a diretoria aprovar (pedido, cotação, ok da justificativa, aprovação), com o motivo
--       (3 letras ou mais), mudando só os campos do cancelamento;
--    b) desfazem a autorização enquanto Compras não lançou a cotação: a ordem volta de "cotação" para "pedido" (aí dá
--       para editar e autorizar de novo), com o motivo, mudando só status, coord, autorizacaoDesfeita e desfeitas. Não
--       vale para a autorização automática (pedido de quem é da gestão) nem depois de uma nova cotação pedida.
--    Para os outros acessos "só inclui", voltar a ordem para "pedido" continua barrado. Quem pediu continua como na 0059.
-- 2. Compras: o número da ordem passa a ser dado pelo banco (o próximo depois do maior, de todas as ordens), porque cada
--    pessoa contava só as ordens que vê e os números se repetiam. O número não muda depois. As ordens que já existem são
--    renumeradas pela data do pedido (1, 2, 3...); o número antigo fica em "numeroAntigo".
-- 3. Matéria-prima por área: marca no perfil (Cadastros › Equipe) "mpEditaForn" (edita Fornecedores) e "mpEditaLaudos"
--    (edita Laudos). Com a marca, a pessoa do escritório altera fornecedores (ou altera e apaga laudos, e apaga o arquivo
--    do laudo) mesmo com "só inclui" ou "só visualiza" no login. Antes, só a senha mestre apagava laudos (0008); continua
--    apagando. Fornecedor não se apaga (só desativa), como antes.

-- ===== 1. Compras: cancelar e desfazer a autorização =====
create or replace function public.oc_so_inclui_0058()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  k text;
  v_r text;
  v_eid text := '';
  v_dono boolean;
  v_autoriza boolean;
  st_old text := coalesce(old.data ->> 'status', '');
  st_new text := coalesce(new.data ->> 'status', '');
begin
  if new.colecao <> 'compras-ordens' or tg_op <> 'UPDATE' then return new; end if;
  if auth.jwt() is null then return new; end if; -- manutenção direta no banco
  if not public.so_inclui() or coalesce(public.papel_atual(), '') <> 'equipe' then return new; end if;

  v_r := coalesce(public.ref_atual(), '');
  if v_r like 'escritorio:%' then v_eid := substr(v_r, 12); end if;
  v_dono := v_r <> '' and (coalesce(old.data -> 'pedido' ->> 'ref', '') = v_r
    or (v_eid <> '' and coalesce(old.data -> 'pedido' ->> 'id', '') = v_eid));

  if v_dono then
    foreach k in array array['pedido', 'numero', 'criadoEm'] loop
      if (new.data -> k) is distinct from (old.data -> k) then
        raise exception 'so_inclui' using errcode = '42501';
      end if;
    end loop;
    if st_new = 'cancelada' and st_old <> 'cancelada'
       and length(btrim(coalesce(new.data -> 'cancelamento' ->> 'motivo', ''))) < 3 then
      raise exception 'Escreva o motivo do cancelamento.';
    end if;
    if ((new.data -> 'itens') is distinct from (old.data -> 'itens') or (new.data -> 'setor') is distinct from (old.data -> 'setor')
        or (new.data -> 'urgencia') is distinct from (old.data -> 'urgencia') or (new.data -> 'obs') is distinct from (old.data -> 'obs'))
       and length(btrim(coalesce(new.data -> 'edicao' ->> 'motivo', ''))) < 3 then
      raise exception 'Escreva o motivo da alteração.';
    end if;
    return new;
  end if;

  v_autoriza := public.oc_autoriza_0065(old.data)
    or (v_eid <> '' and jsonb_typeof(old.data -> 'coord') = 'object' and coalesce(old.data -> 'coord' ->> 'id', '') = v_eid);

  -- cancelar (0068): quem autoriza, até a diretoria aprovar
  if st_new = 'cancelada' and st_old <> 'cancelada' then
    if not v_autoriza or st_old not in ('pedido', 'cotacao', 'justificativa', 'aprovacao') then
      raise exception 'so_inclui' using errcode = '42501';
    end if;
    if exists (select 1 from (select jsonb_object_keys(new.data) union select jsonb_object_keys(old.data)) x(c)
                where x.c not in ('status', 'cancelamento', 'canceladaEm', 'canceladaPor', 'atualizadoEm')
                  and (new.data -> x.c) is distinct from (old.data -> x.c)) then
      raise exception 'so_inclui' using errcode = '42501';
    end if;
    if length(btrim(coalesce(new.data -> 'cancelamento' ->> 'motivo', ''))) < 3 then
      raise exception 'Escreva o motivo do cancelamento.';
    end if;
    return new;
  end if;

  -- desfazer a autorização (0068): de "cotação" para "pedido", enquanto Compras não lançou a cotação
  if st_new = 'pedido' and st_old <> 'pedido' then
    if not v_autoriza or st_old <> 'cotacao' or jsonb_typeof(old.data -> 'cotacao') = 'object'
       or (jsonb_typeof(old.data -> 'recotacoes') = 'array' and jsonb_array_length(old.data -> 'recotacoes') > 0)
       or jsonb_typeof(old.data -> 'coord') <> 'object' or coalesce(old.data -> 'coord' ->> 'automatica', '') = 'true' then
      raise exception 'so_inclui' using errcode = '42501';
    end if;
    if exists (select 1 from (select jsonb_object_keys(new.data) union select jsonb_object_keys(old.data)) x(c)
                where x.c not in ('status', 'coord', 'autorizacaoDesfeita', 'desfeitas', 'atualizadoEm')
                  and (new.data -> x.c) is distinct from (old.data -> x.c)) then
      raise exception 'so_inclui' using errcode = '42501';
    end if;
    if length(btrim(coalesce(new.data -> 'autorizacaoDesfeita' ->> 'motivo', ''))) < 3 then
      raise exception 'Escreva o motivo.';
    end if;
    return new;
  end if;

  -- quem autoriza: altera o pedido que espera a autorização, com o motivo (0065)
  if st_old = 'pedido' and st_new = 'pedido' and public.oc_autoriza_0065(old.data) then
    foreach k in array array['pedido', 'numero', 'criadoEm', 'cancelamento', 'canceladaEm', 'canceladaPor', 'autorizacaoDesfeita', 'desfeitas'] loop
      if (new.data -> k) is distinct from (old.data -> k) then
        raise exception 'so_inclui' using errcode = '42501';
      end if;
    end loop;
    if ((new.data -> 'itens') is distinct from (old.data -> 'itens') or (new.data -> 'setor') is distinct from (old.data -> 'setor')
        or (new.data -> 'urgencia') is distinct from (old.data -> 'urgencia') or (new.data -> 'obs') is distinct from (old.data -> 'obs'))
       and length(btrim(coalesce(new.data -> 'edicao' ->> 'motivo', ''))) < 3 then
      raise exception 'Escreva o motivo da alteração.';
    end if;
    return new;
  end if;

  -- os outros: só assinam as etapas (0058)
  foreach k in array array['itens', 'setor', 'urgencia', 'obs', 'pedido', 'numero', 'criadoEm', 'edicao', 'edicoes', 'cancelamento', 'canceladaEm', 'canceladaPor', 'autorizacaoDesfeita', 'desfeitas'] loop
    if (new.data -> k) is distinct from (old.data -> k) then
      raise exception 'so_inclui' using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.oc_so_inclui_0058() from public, anon, authenticated;

-- ===== 2. Compras: número único dado pelo banco =====
create or replace function public.oc_numero_0068()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  atual jsonb;
  n bigint;
begin
  if new.colecao <> 'compras-ordens' then return new; end if;
  if tg_op = 'UPDATE' then
    if auth.jwt() is null or coalesce(public.papel_atual(), '') = '' then return new; end if; -- manutenção direta no banco (renumeração abaixo)
    if old.data ? 'numero' and (new.data -> 'numero') is distinct from (old.data -> 'numero') then
      new.data := jsonb_set(new.data, '{numero}', old.data -> 'numero');
    end if;
    return new;
  end if;
  -- INSERT: a gravação de uma ordem que já existe chega aqui antes do "on conflict": mantém o número dela
  select data into atual from public.docs where colecao = new.colecao and id = new.id;
  if atual is not null then
    if atual ? 'numero' then new.data := jsonb_set(new.data, '{numero}', atual -> 'numero'); end if;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('levissima:compras-ordens:numero'));
  select coalesce(max(case when (data ->> 'numero') ~ '^[0-9]{1,9}$' then (data ->> 'numero')::bigint end), 0) + 1 into n
    from public.docs where colecao = 'compras-ordens';
  new.data := jsonb_set(coalesce(new.data, '{}'::jsonb), '{numero}', to_jsonb(n));
  return new;
end $$;
revoke execute on function public.oc_numero_0068() from public, anon, authenticated;

create or replace trigger docs_oc_numero_0068 before insert or update on public.docs
  for each row when (new.colecao = 'compras-ordens') execute function public.oc_numero_0068();

-- renumera as ordens que já existem pela data do pedido (o número antigo fica guardado)
with ord as (
  select id, row_number() over (order by coalesce(nullif(data ->> 'criadoEm', ''), data -> 'pedido' ->> 'em', ''), id) as n
    from public.docs where colecao = 'compras-ordens'
)
update public.docs d
   set data = jsonb_set(d.data, '{numero}', to_jsonb(ord.n))
              || case when d.data ? 'numeroAntigo' then '{}'::jsonb else jsonb_build_object('numeroAntigo', d.data -> 'numero') end
  from ord
 where d.colecao = 'compras-ordens' and d.id = ord.id and (d.data -> 'numero') is distinct from to_jsonb(ord.n);

-- ===== 3. Matéria-prima por área =====
create or replace function public.mp_edita_0068(p_area text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  r text := coalesce(public.ref_atual(), '');
  campo text;
  m jsonb;
begin
  if coalesce(public.papel_atual(), '') <> 'equipe' or r not like 'escritorio:%' then return false; end if;
  campo := case p_area when 'fornecedores' then 'mpEditaForn' when 'laudos' then 'mpEditaLaudos' end;
  if campo is null then return false; end if;
  select data into m from public.docs where colecao = 'equipe' and id = substr(r, 12);
  return m is not null and (m -> campo) = 'true'::jsonb;
end $$;
revoke execute on function public.mp_edita_0068(text) from public, anon;
grant execute on function public.mp_edita_0068(text) to authenticated;

-- "só inclui": as exceções da 0067 continuam; entram fornecedores e laudos de quem tem a marca
alter policy "so_inclui_nao_altera_0014" on public.docs
  using (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data))
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))))
  with check (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data))
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))));
alter policy "so_inclui_nao_apaga_0014" on public.docs
  using (not (select public.so_inclui()) or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))));

-- "só visualiza" no login (todas as abas): o mesmo para quem tem a marca
alter policy so_ver_nao_grava_0021 on public.docs
  with check (not (select public.so_ver())
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))));
alter policy so_ver_nao_altera_0021 on public.docs
  using (not (select public.so_ver())
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))))
  with check (not (select public.so_ver())
         or (colecao = 'fornecedores' and (select public.mp_edita_0068('fornecedores')))
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))));
alter policy so_ver_nao_apaga_0021 on public.docs
  using (not (select public.so_ver()) or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))));

-- apagar laudos: a senha mestre (0008) e quem tem a marca "edita Laudos"
alter policy "mestre_apaga_0008" on public.docs
  using (not public.colecao_apaga_mestre_0008(colecao) or (select public.papel_atual()) = 'mestre'
         or (colecao = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))));

-- arquivo do laudo: quem tem a marca também apaga (ao excluir o laudo ou trocar o arquivo)
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'fornecedores-laudos: quem edita laudos apaga') then
    create policy "fornecedores-laudos: quem edita laudos apaga" on storage.objects for delete to authenticated
      using (bucket_id = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos')));
  end if;
end $$;
alter policy "so-inclui: nao apaga" on storage.objects
  using (not (select public.so_inclui())
         or (bucket_id in ('modulos-fotos', 'modulos-docs') and (select public.papel_atual()) <> 'mestre')
         or (bucket_id = 'fornecedores-laudos' and (select public.mp_edita_0068('laudos'))));
