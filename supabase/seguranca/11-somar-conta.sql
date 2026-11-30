-- Etapa 2, passo "somar": cadastro no checkout sem login, regras de dono para quem está logado e regras de
-- administrador onde só existiam as abertas. Não remove nada.
-- O celular e o id do cliente NÃO provam identidade.
begin;

do $$
begin
  if to_regprocedure('public.chamador_confiavel()') is null then
    raise exception 'Aplique antes a etapa 1 (01-contencao.sql). Nada foi alterado.';
  end if;
  if to_regprocedure('public.meus_cliente_ids()') is not null then
    raise exception 'As regras de conta da etapa 2 já existem. Nada foi alterado.';
  end if;
end $$;

-- INTERNA: devolve o id do cadastro, que o site nunca pode receber. Só as funções de checkout (13) a usam.
-- Se o celular existe, devolve o id SEM alterar nada; senão cria.
create function public.registrar_cliente_pedido(p_nome text, p_celular text, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_nome text := btrim(coalesce(p_nome, ''));
  v_email text := nullif(btrim(coalesce(p_email, '')), '');
  v_id uuid;
begin
  if p_celular is null or p_celular !~ '^[0-9]{10,11}$' then
    raise exception 'CADASTRO_INVALIDO: Informe um telefone válido com DDD.' using errcode = '22023';
  end if;
  if char_length(v_nome) not between 1 and 80 then
    raise exception 'CADASTRO_INVALIDO: Informe um nome de até 80 letras.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_email, '')) > 120 then
    raise exception 'CADASTRO_INVALIDO: E-mail longo demais.' using errcode = '22023';
  end if;
  insert into public.clientes (celular, nome, email) values (p_celular, v_nome, v_email)
    on conflict (celular) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.clientes where celular = p_celular;
  end if;
  return v_id;
end $$;
revoke all on function public.registrar_cliente_pedido(text, text, text) from public, anon, authenticated;
grant execute on function public.registrar_cliente_pedido(text, text, text) to service_role;

-- cadastros de quem está logado (security definer evita recursão entre as regras)
create function public.meus_cliente_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.clientes where auth_user_id = auth.uid()
$$;
revoke all on function public.meus_cliente_ids() from public, anon;
grant execute on function public.meus_cliente_ids() to authenticated, service_role;

-- vínculo com a conta e celular: só equipe ou servidor. Com o celular de outra pessoa, um logado passaria a
-- receber no seu cadastro os pedidos que ela fizesse depois.
create function public.etapa2_proteger_vinculo() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.chamador_confiavel() then return new; end if;
  if tg_op = 'INSERT' then
    if new.auth_user_id is not null then
      raise exception 'Não é permitido vincular uma conta por aqui.' using errcode = '42501';
    end if;
  elsif new.auth_user_id is distinct from old.auth_user_id or new.celular is distinct from old.celular then
    raise exception 'O vínculo e o celular do cadastro só são alterados pela loja.' using errcode = '42501';
  end if;
  -- totais e marca de teste: aqui vale quem escreve DIRETO na tabela. As funções internas do pedido
  -- (que rodam como dono do banco, mesmo chamadas por um visitante) continuam atualizando os totais.
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if coalesce(new.total_pedidos, 0) <> 0 or coalesce(new.valor_gasto, 0) <> 0
         or new.ultimo_pedido is not null or coalesce(new.eh_teste, false) then
        raise exception 'Estes campos do cadastro são controlados pela loja.' using errcode = '42501';
      end if;
    elsif new.total_pedidos is distinct from old.total_pedidos or new.valor_gasto is distinct from old.valor_gasto
       or new.ultimo_pedido is distinct from old.ultimo_pedido or new.eh_teste is distinct from old.eh_teste then
      raise exception 'Estes campos do cadastro são controlados pela loja.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.etapa2_proteger_vinculo() from public, anon, authenticated;
create trigger etapa2_proteger_vinculo before insert or update on public.clientes
  for each row execute function public.etapa2_proteger_vinculo();

-- regras de administrador: sem elas o painel só funciona por causa das regras abertas
do $$
declare t text;
begin
  foreach t in array array['clientes','cliente_enderecos','conversas','mensagens','cliente_pontos','pontos_extrato','pedido_cupons'] loop
    execute format('create policy etapa2_admin on public.%I for all to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()))', t);
  end loop;
end $$;

-- regras de dono
create policy etapa2_dono_ler on public.clientes for select to authenticated
  using (auth_user_id = (select auth.uid()));
create policy etapa2_dono_alterar on public.clientes for update to authenticated
  using (auth_user_id = (select auth.uid())) with check (auth_user_id = (select auth.uid()));
create policy etapa2_dono on public.cliente_enderecos for all to authenticated
  using (cliente_id in (select public.meus_cliente_ids()))
  with check (cliente_id in (select public.meus_cliente_ids()));
create policy etapa2_dono_ler on public.pedidos for select to authenticated
  using (cliente_id in (select public.meus_cliente_ids()));
create policy etapa2_dono_ler on public.pedido_itens for select to authenticated
  using (pedido_id in (select p.id from public.pedidos p where p.cliente_id in (select public.meus_cliente_ids())));
create policy etapa2_dono_ler on public.pedido_item_adicionais for select to authenticated
  using (pedido_item_id in (select i.id from public.pedido_itens i join public.pedidos p on p.id = i.pedido_id
                             where p.cliente_id in (select public.meus_cliente_ids())));
create policy etapa2_dono_ler on public.pedido_item_combo_escolhas for select to authenticated
  using (pedido_item_id in (select i.id from public.pedido_itens i join public.pedidos p on p.id = i.pedido_id
                             where p.cliente_id in (select public.meus_cliente_ids())));
create policy etapa2_dono_ler on public.pedido_cupons for select to authenticated
  using (pedido_id in (select p.id from public.pedidos p where p.cliente_id in (select public.meus_cliente_ids())));
create policy etapa2_dono_ler on public.cupons for select to authenticated
  using (cliente_id in (select public.meus_cliente_ids()));
create policy etapa2_dono_ler on public.cliente_pontos for select to authenticated
  using (cliente_id in (select public.meus_cliente_ids()));
create policy etapa2_dono_ler on public.pontos_extrato for select to authenticated
  using (cliente_id in (select public.meus_cliente_ids()));
create policy etapa2_dono_ler on public.conversas for select to authenticated
  using (cliente_id in (select public.meus_cliente_ids()));
create policy etapa2_dono_ler on public.mensagens for select to authenticated
  using (conversa_id in (select c.id from public.conversas c where c.cliente_id in (select public.meus_cliente_ids())));

commit;
select 'conta e regras de acesso criadas' as resultado;
