-- LEVÍSSIMA · 0067: tarefas distribuídas pelos gestores (pedido de 30/11/2026, aba Tarefas).
-- (Aplicada no Supabase como "0066_tarefas"; as funções e políticas levam o sufixo _0066. A 0066 do repositório é a dos
-- requisitos normativos dos documentos, de outra sessão.)
-- * Coleção tarefas (docs): uma tarefa por pessoa (para: id, nome, ref), com quem distribuiu (de), o que fazer, prazo,
--   prioridade, leitura (“Li e entendi”), andamento, conclusão e cancelamento.
-- * Quem vê: quem distribuiu, quem recebeu, o diretor (cargo) e a senha mestre/diretoria.
-- * O número é dado pelo banco; quem distribuiu fica carimbado pelo login e ninguém troca o número nem quem distribuiu.
-- * Quem distribuiu altera a tarefa (texto, prazo, prioridade, para quem), cancela e reabre. Quem recebeu só confirma a
--   leitura, registra o andamento e conclui (não reabre nem mexe no resto). A senha mestre altera tudo; a diretoria
--   (só inclui) como quem distribuiu ou recebeu. Ninguém apaga (só a senha mestre).
-- * Com o acesso "só inclui" (todas as abas), quem distribuiu e quem recebeu continuam alterando a tarefa (como os
--   chamados da 0061 e as ordens de compra da 0058).

create or replace function public.tarefa_visivel_0066(d jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  r text := coalesce(public.ref_atual(), '');
  p text := coalesce(public.papel_atual(), '');
  eid text := '';
  m jsonb;
begin
  if p = 'mestre' then return true; end if;
  if p <> 'equipe' or r = '' then return false; end if;
  if coalesce(d -> 'de' ->> 'ref', '') = r or coalesce(d -> 'para' ->> 'ref', '') = r then return true; end if;
  if r like 'escritorio:%' then eid := substr(r, 12); end if;
  if eid = '' then return false; end if;
  if coalesce(d -> 'para' ->> 'id', '') = eid or coalesce(d -> 'de' ->> 'id', '') = eid then return true; end if;
  select data into m from public.docs where colecao = 'equipe' and id = eid;
  return m is not null and m ->> 'cargo' = 'diretor';
end $$;
revoke execute on function public.tarefa_visivel_0066(jsonb) from public, anon;
grant execute on function public.tarefa_visivel_0066(jsonb) to authenticated;

create or replace function public.tarefa_0066()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  livres text[] := array['leitura', 'andamento', 'status', 'conclusao', 'atualizadoEm', 'hist'];
  r text; eid text := ''; a jsonb; b jsonb; k text; st0 text; st1 text; n int;
  sou_de boolean; sou_para boolean;
begin
  if new.colecao <> 'tarefas' then return new; end if;
  if tg_op = 'INSERT' then
    if exists (select 1 from public.docs where colecao = new.colecao and id = new.id) then return new; end if; -- gravação de uma que já existe: vale o UPDATE
    if coalesce(new.data -> 'para' ->> 'id', '') = '' then raise exception 'tarefa_sem_responsavel' using errcode = '22023'; end if;
    if coalesce(new.data ->> 'numero', '') !~ '^\d+$' then
      perform pg_advisory_xact_lock(hashtext('tarefas-numero'));
      select coalesce(max((data ->> 'numero')::int), 0) + 1 into n from public.docs where colecao = 'tarefas' and (data ->> 'numero') ~ '^\d+$';
      new.data := jsonb_set(new.data, '{numero}', to_jsonb(n));
    end if;
    if auth.jwt() is not null then
      new.data := jsonb_set(new.data, '{de}', coalesce(new.data -> 'de', '{}'::jsonb)
        || jsonb_build_object('ref', coalesce(public.ref_atual(), ''), 'papel', coalesce(public.papel_atual(), '')));
      new.data := jsonb_set(new.data, '{status}', '"aberta"');
    end if;
    return new;
  end if;
  if auth.jwt() is null then return new; end if; -- manutenção direta no banco
  if (new.data -> 'numero') is distinct from (old.data -> 'numero') or (new.data -> 'de') is distinct from (old.data -> 'de') then
    raise exception 'tarefa_travada' using errcode = '42501';
  end if;
  if coalesce(public.papel_atual(), '') = 'mestre' and not public.so_inclui() then return new; end if;
  r := coalesce(public.ref_atual(), '');
  if r like 'escritorio:%' then eid := substr(r, 12); end if;
  sou_de := r <> '' and (coalesce(old.data -> 'de' ->> 'ref', '') = r or (eid <> '' and coalesce(old.data -> 'de' ->> 'id', '') = eid));
  if sou_de then return new; end if;
  sou_para := r <> '' and (coalesce(old.data -> 'para' ->> 'ref', '') = r or (eid <> '' and coalesce(old.data -> 'para' ->> 'id', '') = eid));
  if not sou_para then raise exception 'tarefa_sem_permissao' using errcode = '42501'; end if;
  a := old.data; b := new.data;
  foreach k in array livres loop a := a - k; b := b - k; end loop;
  if a is distinct from b then raise exception 'tarefa_travada' using errcode = '42501'; end if;
  st0 := coalesce(old.data ->> 'status', ''); st1 := coalesce(new.data ->> 'status', '');
  if st0 <> st1 and not ((st0 = 'aberta' and st1 in ('andamento', 'concluida')) or (st0 = 'andamento' and st1 = 'concluida')) then
    raise exception 'tarefa_travada' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.tarefa_0066() from public, anon, authenticated;

create or replace trigger docs_tarefa_0066 before insert or update on public.docs
  for each row execute function public.tarefa_0066();

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'docs' and policyname = 'tarefas_0066') then
    create policy "tarefas_0066" on public.docs as restrictive for all to authenticated
      using (colecao <> 'tarefas' or public.tarefa_visivel_0066(data))
      with check (colecao <> 'tarefas' or public.tarefa_visivel_0066(data));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'docs' and policyname = 'tarefas_apaga_0066') then
    create policy "tarefas_apaga_0066" on public.docs as restrictive for delete to authenticated
      using (colecao <> 'tarefas' or (select public.papel_atual()) = 'mestre' and not (select public.so_inclui()));
  end if;
end $$;

-- "só inclui" (todas as abas): quem vê a tarefa (quem distribuiu, quem recebeu) continua alterando; o gatilho acima
-- confere o que cada um pode mudar. As exceções das ordens de compra (0058) e dos chamados (0061) continuam.
alter policy "so_inclui_nao_altera_0014" on public.docs
  using (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data)))
  with check (not (select public.so_inclui())
         or (colecao = 'compras-ordens' and (select public.papel_atual()) = 'equipe')
         or (colecao = 'chamados' and public.chamado_visivel_0045(data))
         or (colecao = 'tarefas' and public.tarefa_visivel_0066(data)));
