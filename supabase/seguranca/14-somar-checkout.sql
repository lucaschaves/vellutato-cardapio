-- Etapa 2, passo "somar": checkout sem id de cadastro. O site manda nome e celular; o banco acha ou cria o
-- cadastro por dentro e NÃO devolve o id. Cada função pública chama a atual, onde seguem preço, estoque,
-- frete, cupom e as travas da etapa 1. Não remove nada. Depende do 11 e do 13.
begin;

do $$
begin
  if to_regprocedure('public.registrar_cliente_pedido(text,text,text)') is null then
    raise exception 'Aplique antes o 11-somar-conta.sql. Nada foi alterado.';
  end if;
  if to_regprocedure('public.validar_cupom_regra(text,numeric,uuid)') is null then
    raise exception 'Aplique antes o 13-somar-cupons.sql. Nada foi alterado.';
  end if;
  if to_regprocedure('public.cliente_do_checkout(text,text,text)') is not null then
    raise exception 'As funções de checkout da etapa 2 já existem. Nada foi alterado.';
  end if;
end $$;

-- INTERNA. Logado com cadastro: sempre o dele. Senão, o do celular (criando se não existir).
create function public.cliente_do_checkout(p_nome text, p_celular text, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is not null then
    select id into v_id from public.clientes where auth_user_id = auth.uid() limit 1;
    if v_id is not null then return v_id; end if;
  end if;
  return public.registrar_cliente_pedido(left(btrim(coalesce(p_nome, '')), 80),
    regexp_replace(coalesce(p_celular, ''), '\D', '', 'g'),
    case when char_length(btrim(coalesce(p_email, ''))) <= 120 then p_email end); -- e-mail ruim não derruba o pedido
end $$;

-- INTERNAS ----------------------------------------------------------------------------------------------
-- cadastro de quem está logado (nulo para visitante). É o único que dá direito a cupom exclusivo.
create function public.cadastro_logado() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.clientes where auth.uid() is not null and auth_user_id = auth.uid() limit 1
$$;

-- confere o cupom principal e os combinados ANTES de criar o pedido (a função antiga que anexa não confere nada)
create function public.conferir_cupons_checkout(p_cupom_id uuid, p_cupons jsonb, p_itens jsonb, p_cliente uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_proprio uuid := public.cadastro_logado();
  v_cupom public.cupons%rowtype;
  v_item jsonb;
  v_resposta jsonb;
  v_vistos uuid[] := '{}';
  v_total integer;
begin
  if p_cupom_id is not null then
    select * into v_cupom from public.cupons where id = p_cupom_id;
    if found and public.cupom_exige_login(v_cupom, v_proprio) then
      raise exception 'CUPOM_INVALIDO: Este cupom é exclusivo. Peça ajuda à loja para usar.';
    end if;
  end if;
  if p_cupons is null then return; end if;
  if jsonb_typeof(p_cupons) <> 'array' then
    raise exception 'CUPOM_INVALIDO: Lista de cupons inválida.';
  end if;
  v_total := jsonb_array_length(p_cupons);
  if v_total = 0 then return; end if;
  if v_total > 5 or p_cupom_id is null then
    raise exception 'CUPOM_INVALIDO: Lista de cupons inválida.';
  end if;
  for v_item in select value from jsonb_array_elements(p_cupons) loop
    select * into v_cupom from public.cupons where id = (v_item ->> 'cupom_id')::uuid;
    if not found or v_cupom.id = any (v_vistos) then
      raise exception 'CUPOM_INVALIDO: Lista de cupons inválida.';
    end if;
    v_vistos := v_vistos || v_cupom.id;
    if public.cupom_exige_login(v_cupom, v_proprio) then
      raise exception 'CUPOM_INVALIDO: Este cupom é exclusivo. Peça ajuda à loja para usar.';
    end if;
    if v_total > 1 and not coalesce(v_cupom.acumulativo, false) then
      raise exception 'CUPOM_INVALIDO: Um dos cupons não pode ser combinado.';
    end if;
    v_resposta := public.validar_cupom(v_cupom.codigo, public.subtotal_itens_from_json(p_itens), p_cliente);
    if coalesce((v_resposta ->> 'ok')::boolean, false) is not true then
      raise exception 'CUPOM_INVALIDO: %', coalesce(v_resposta ->> 'erro', 'Cupom inválido.');
    end if;
    if coalesce((v_item ->> 'desconto')::numeric, 0) not between 0 and (v_resposta -> 'cupom' ->> 'desconto')::numeric + 0.02 then
      raise exception 'CUPOM_INVALIDO: Desconto do cupom inconsistente.';
    end if;
  end loop;
  if not p_cupom_id = any (v_vistos) then
    raise exception 'CUPOM_INVALIDO: Lista de cupons inválida.';
  end if;
end $$;

-- PÚBLICAS ----------------------------------------------------------------------------------------------
create function public.criar_pedido_delivery_publico(
  p_cliente_nome text, p_cliente_celular text, p_cupom_id uuid, p_desconto numeric, p_identificador text,
  p_total numeric, p_valor_total numeric, p_itens jsonb, p_modalidade text, p_status_pagamento text,
  p_taxa_entrega numeric, p_subtotal_itens numeric, p_cpf_nota text, p_endereco_json jsonb, p_distancia_km numeric,
  p_desconto_frete numeric default 0, p_acrescimo_clima numeric default 0,
  p_agendado_para timestamptz default null, p_email text default null, p_cupons jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_cliente uuid; v_pedido jsonb;
begin
  v_cliente := public.cliente_do_checkout(p_cliente_nome, p_cliente_celular, p_email);
  perform public.conferir_cupons_checkout(p_cupom_id, p_cupons, p_itens, v_cliente);
  v_pedido := public.criar_pedido_delivery(p_cliente_nome, p_cliente_celular, v_cliente,
    p_cupom_id, p_desconto, p_identificador, p_total, p_valor_total, p_itens, p_modalidade, p_status_pagamento,
    p_taxa_entrega, p_subtotal_itens, p_cpf_nota, p_endereco_json, p_distancia_km, p_desconto_frete,
    p_acrescimo_clima, p_agendado_para);
  if jsonb_array_length(coalesce(p_cupons, '[]'::jsonb)) > 0 then
    perform public.anexar_cupons_pedido((v_pedido ->> 'pedido_id')::uuid, p_cupons);
  end if;
  return v_pedido;
end $$;

-- mesa, balcão e totem: sem celular, o pedido segue sem cadastro, como hoje
create function public.criar_pedido_completo_publico(
  p_cliente_nome text, p_cliente_celular text, p_cupom_id uuid, p_desconto numeric, p_origem text,
  p_identificador text, p_total numeric, p_valor_total numeric, p_itens jsonb,
  p_agendado_para timestamptz default null, p_cupons jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_cliente uuid; v_pedido jsonb;
begin
  if coalesce(p_origem, '') not in ('mesa', 'balcao', 'totem') then
    raise exception 'ORIGEM_INVALIDA: Canal de pedido não permitido.' using errcode = '22023';
  end if;
  if btrim(coalesce(p_cliente_celular, '')) <> '' then
    v_cliente := public.cliente_do_checkout(p_cliente_nome, p_cliente_celular);
  end if;
  perform public.conferir_cupons_checkout(p_cupom_id, p_cupons, p_itens, v_cliente);
  v_pedido := public.criar_pedido_completo(p_cliente_nome, p_cliente_celular, v_cliente, p_cupom_id, p_desconto,
    p_origem, p_identificador, p_total, p_valor_total, p_itens, p_agendado_para);
  if jsonb_array_length(coalesce(p_cupons, '[]'::jsonb)) > 0 then
    perform public.anexar_cupons_pedido((v_pedido ->> 'pedido_id')::uuid, p_cupons);
  end if;
  return v_pedido;
end $$;

create function public.criar_pedido_evento_publico(
  p_cliente_nome text, p_cliente_celular text, p_quem_retira text, p_cpf text, p_data_retirada date,
  p_horario text, p_percentual_entrada integer, p_identificador text, p_itens jsonb, p_desconto numeric,
  p_subtotal numeric, p_total numeric, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return public.criar_pedido_evento(p_cliente_nome, p_cliente_celular,
    public.cliente_do_checkout(p_cliente_nome, p_cliente_celular, p_email),
    p_quem_retira, p_cpf, p_data_retirada, p_horario, p_percentual_entrada, p_identificador, p_itens,
    p_desconto, p_subtotal, p_total);
end $$;

-- só PROCURA o cadastro (nunca cria). Mesma resposta de validar_cupom, que não traz o id do cadastro.
create function public.validar_cupom_publico(p_codigo text, p_subtotal numeric, p_celular text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cliente uuid := public.cadastro_logado();
  v_digitos text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_cupom public.cupons%rowtype;
begin
  -- antes de olhar o celular: a resposta sobre um cupom exclusivo não pode depender dele
  select * into v_cupom from public.cupons where upper(codigo) = upper(trim(p_codigo)) limit 1;
  if found and public.cupom_exige_login(v_cupom, v_cliente) then
    return jsonb_build_object('ok', false, 'erro', 'Este cupom é exclusivo. Peça ajuda à loja para usar.');
  end if;
  if v_cliente is null and v_digitos ~ '^[0-9]{10,11}$' then
    select id into v_cliente from public.clientes where celular = v_digitos;
    -- celular válido ainda sem cadastro = cliente sem nenhum uso. O id aleatório não casa com cupom exclusivo,
    -- e a resposta deixa de contar se aquele número já é cliente.
    v_cliente := coalesce(v_cliente, gen_random_uuid());
  end if;
  return public.validar_cupom(p_codigo, p_subtotal, v_cliente);
end $$;

-- aviso ligado só ao pedido
create function public.salvar_push_pedido_publico(p_endpoint text, p_p256dh text, p_auth text, p_pedido_id uuid) returns void
language sql security definer set search_path = public as $$
  select public.salvar_push_subscription(p_endpoint, p_p256dh, p_auth, p_pedido_id, null)
$$;

revoke all on function public.cliente_do_checkout(text, text, text), public.cadastro_logado(),
  public.conferir_cupons_checkout(uuid, jsonb, jsonb, uuid) from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('criar_pedido_delivery_publico', 'criar_pedido_completo_publico', 'criar_pedido_evento_publico',
                      'validar_cupom_publico', 'salvar_push_pedido_publico') loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated, service_role', f);
  end loop;
end $$;

commit;
select 'funções de checkout criadas' as resultado;
