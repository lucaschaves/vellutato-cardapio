-- Black Friday: 50% em uma unidade do cookie/brownie mais barato.
-- Vigência inclusiva em America/Sao_Paulo. Não acumula com cupom (fica o maior;
-- no empate vale a promoção e o cupom não é consumido).

alter table public.loja_config
  add column if not exists black_friday_inicio date,
  add column if not exists black_friday_fim date;

comment on column public.loja_config.black_friday_inicio is
  'Início inclusive da Black Friday (data da loja). Null desliga.';
comment on column public.loja_config.black_friday_fim is
  'Fim inclusive da Black Friday (data da loja). Null desliga.';

alter table public.categorias
  add column if not exists black_friday boolean not null default false;

comment on column public.categorias.black_friday is
  'Produtos desta categoria entram na Black Friday (cookie ou brownie).';

update public.categorias
set black_friday = true
where black_friday = false
  and (
    lower(nome) like '%cookie%'
    or lower(nome) like '%brownie%'
    or lower(slug) like '%cookie%'
    or lower(slug) like '%brownie%'
  );

create or replace function public.desconto_black_friday(p_itens jsonb)
returns numeric
language plpgsql
stable
set search_path = public
as $$
declare
  v_ini date;
  v_fim date;
  v_hoje date;
  v_min numeric;
begin
  select black_friday_inicio, black_friday_fim
    into v_ini, v_fim
  from public.loja_config
  where id = 1;

  v_hoje := (now() at time zone 'America/Sao_Paulo')::date;
  if v_ini is null or v_fim is null or v_hoje < v_ini or v_hoje > v_fim then
    return 0;
  end if;

  select min((item->>'preco_unitario')::numeric)
    into v_min
  from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) item
  join public.produtos p on p.id = (item->>'produto_id')::uuid
  join public.categorias c on c.id = p.categoria_id
  where c.black_friday
    and coalesce((item->>'preco_unitario')::numeric, 0) > 0
    and greatest(coalesce((item->>'quantidade')::integer, 1), 1) >= 1;

  if v_min is null or v_min <= 0 then
    return 0;
  end if;

  return round(v_min / 2, 2);
end;
$$;

comment on function public.desconto_black_friday(jsonb) is
  '50% de uma unidade do item elegível mais barato (preço do produto, sem adicionais).';

-- Devolve o cupom a gravar (null se a Black Friday vence ou não há cupom).
-- p_cupom_exato: delivery exige o valor calculado do cupom; loja aceita a soma
-- já enviada quando ela é maior que a promoção.
create or replace function public.validar_desconto_itens(
  p_itens jsonb,
  p_subtotal numeric,
  p_cupom_id uuid,
  p_cliente_id uuid,
  p_desconto numeric,
  p_cupom_exato boolean
) returns uuid
language plpgsql
volatile
set search_path = public
as $$
declare
  v_bf numeric;
  v_cupom public.cupons%rowtype;
  v_result jsonb;
  v_cupom_desc numeric := 0;
  v_desc numeric := round(coalesce(p_desconto, 0), 2);
begin
  v_bf := public.desconto_black_friday(p_itens);

  if p_cupom_id is not null then
    select * into v_cupom from public.cupons where id = p_cupom_id;
    if not found then
      raise exception 'CUPOM_INVALIDO: Cupom não encontrado.';
    end if;

    v_result := public.validar_cupom(v_cupom.codigo, p_subtotal, p_cliente_id);
    if coalesce((v_result->>'ok')::boolean, false) is not true then
      raise exception 'CUPOM_INVALIDO: %',
        coalesce(v_result->>'erro', 'Cupom inválido.');
    end if;

    v_cupom_desc := round(coalesce(
      nullif(v_result->'cupom'->>'desconto', '')::numeric,
      0
    ), 2);
  end if;

  if v_bf > 0
     and abs(v_desc - v_bf) <= 0.02
     and v_bf + 0.02 >= v_cupom_desc then
    return null;
  end if;

  if p_cupom_id is not null then
    if v_desc + 0.02 < v_bf then
      raise exception 'DESCONTO_INVALIDO: A Black Friday é maior que o cupom.';
    end if;
    if p_cupom_exato and abs(v_desc - v_cupom_desc) > 0.02 then
      raise exception 'CUPOM_INVALIDO: Desconto do cupom inconsistente.';
    end if;
    return p_cupom_id;
  end if;

  if v_bf > 0 then
    raise exception 'DESCONTO_INVALIDO: Desconto da Black Friday inconsistente.';
  end if;

  if v_desc > 0.02 and p_cupom_exato then
    raise exception 'CUPOM_INVALIDO: Desconto informado sem cupom.';
  end if;

  return null;
end;
$$;

revoke all on function public.validar_desconto_itens(jsonb, numeric, uuid, uuid, numeric, boolean)
  from public, anon, authenticated;

create or replace function public.criar_pedido_completo(
  p_cliente_nome text,
  p_cliente_celular text,
  p_cliente_id uuid,
  p_cupom_id uuid,
  p_desconto numeric,
  p_origem text,
  p_identificador text,
  p_total numeric,
  p_valor_total numeric,
  p_itens jsonb,
  p_agendado_para timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status_loja jsonb;
  v_config public.loja_config%rowtype;
  v_pedidos_ativos integer;
  v_pedido_id uuid;
  v_sequencia integer;
  v_item jsonb;
  v_item_id uuid;
  v_adc jsonb;
  v_escolha jsonb;
  v_agendado timestamptz;
  v_status public.tipo_status_pedido;
  v_modo_item text;
  v_prod_encomenda boolean;
  v_subtotal_itens numeric;
  v_cupom_efetivo uuid;
begin
  v_agendado := coalesce(p_agendado_para, public.resolver_encomenda_itens(p_itens));

  v_status_loja := public.loja_aberta_agora();
  if v_agendado is not null then
    perform public.validar_retirada_encomenda(v_agendado);
  elsif not (v_status_loja->>'aberta')::boolean then
    raise exception 'LOJA_FECHADA: %', coalesce(v_status_loja->>'motivo', 'Loja fechada no momento.');
  end if;

  select * into v_config from public.loja_config where id = 1;
  if v_config.limite_pedidos_ativos is not null and v_agendado is null then
    select count(*) into v_pedidos_ativos
    from public.pedidos
    where status in ('pendente', 'em_producao')
      and agendado_para is null;

    if v_pedidos_ativos >= v_config.limite_pedidos_ativos then
      raise exception 'LOJA_CHEIA: Estamos com muitos pedidos agora. Tente novamente em alguns minutos.';
    end if;
  end if;

  if p_itens is null or jsonb_array_length(p_itens) = 0 then
    raise exception 'Pedido sem itens.';
  end if;

  v_subtotal_itens := public.subtotal_itens_from_json(p_itens);
  v_cupom_efetivo := public.validar_desconto_itens(
    p_itens,
    v_subtotal_itens,
    p_cupom_id,
    p_cliente_id,
    p_desconto,
    false
  );

  if abs(
    coalesce(p_total, 0)
    - round(greatest(v_subtotal_itens - coalesce(p_desconto, 0), 0), 2)
  ) > 0.02 then
    raise exception 'TOTAL_INVALIDO: Total do pedido inconsistente.';
  end if;

  v_status := case when v_agendado is not null then 'pendente'::public.tipo_status_pedido
                   else 'em_producao'::public.tipo_status_pedido end;

  insert into public.pedidos (
    cliente_nome, cliente_celular, cliente_id, cupom_id, desconto_aplicado,
    status, origem, identificador, total, valor_total, agendado_para
  ) values (
    trim(p_cliente_nome),
    nullif(p_cliente_celular, ''),
    p_cliente_id,
    v_cupom_efetivo,
    case when coalesce(p_desconto, 0) > 0 then p_desconto else null end,
    v_status,
    p_origem::public.tipo_origem_pedido,
    p_identificador,
    p_total,
    p_valor_total,
    v_agendado
  )
  returning id, sequencia_pedido into v_pedido_id, v_sequencia;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    select coalesce(encomenda_programada, false) into v_prod_encomenda
    from public.produtos where id = (v_item->>'produto_id')::uuid;

    v_modo_item := null;
    if v_prod_encomenda then
      v_modo_item := coalesce(
        nullif(trim(v_item->>'modo_encomenda'), ''),
        (public.calcular_disponibilidade_encomenda((v_item->>'produto_id')::uuid)->>'modo')
      );
      if v_modo_item not in ('pronto', 'encomenda') then
        raise exception 'ENCOMENDA_INDISPONIVEL: Produto indisponível.';
      end if;
    end if;

    insert into public.pedido_itens (
      pedido_id, produto_id, quantidade, preco_unitario, observacoes, modo_consumo, modo_encomenda
    ) values (
      v_pedido_id,
      (v_item->>'produto_id')::uuid,
      greatest((v_item->>'quantidade')::integer, 1),
      (v_item->>'preco_unitario')::numeric,
      nullif(trim(coalesce(v_item->>'observacoes', '')), ''),
      v_item->>'modo_consumo',
      v_modo_item
    )
    returning id into v_item_id;

    for v_adc in select * from jsonb_array_elements(coalesce(v_item->'adicionais', '[]'::jsonb))
    loop
      insert into public.pedido_item_adicionais (
        pedido_item_id, adicional_id, preco_aplicado
      ) values (
        v_item_id,
        (v_adc->>'adicional_id')::uuid,
        (v_adc->>'preco_aplicado')::numeric
      );
    end loop;

    for v_escolha in select * from jsonb_array_elements(coalesce(v_item->'combo_escolhas', '[]'::jsonb))
    loop
      insert into public.pedido_item_combo_escolhas (
        pedido_item_id, grupo_id, produto_escolhido_id,
        nome_grupo, nome_produto, delta_preco
      ) values (
        v_item_id,
        (v_escolha->>'grupo_id')::uuid,
        (v_escolha->>'produto_escolhido_id')::uuid,
        v_escolha->>'nome_grupo',
        v_escolha->>'nome_produto',
        coalesce((v_escolha->>'delta_preco')::numeric, 0)
      );
    end loop;
  end loop;

  perform public.processar_pedido_pos_criacao(v_pedido_id, v_cupom_efetivo);

  return jsonb_build_object(
    'pedido_id', v_pedido_id,
    'sequencia_pedido', v_sequencia,
    'agendado_para', v_agendado
  );
end;
$$;

grant execute on function public.criar_pedido_completo(
  text, text, uuid, uuid, numeric, text, text, numeric, numeric, jsonb, timestamptz
) to anon, authenticated;

create or replace function public.criar_pedido_delivery(
  p_cliente_nome text,
  p_cliente_celular text,
  p_cliente_id uuid,
  p_cupom_id uuid,
  p_desconto numeric,
  p_identificador text,
  p_total numeric,
  p_valor_total numeric,
  p_itens jsonb,
  p_modalidade text,
  p_status_pagamento text,
  p_taxa_entrega numeric,
  p_subtotal_itens numeric,
  p_cpf_nota text,
  p_endereco_json jsonb,
  p_distancia_km numeric,
  p_desconto_frete numeric default 0,
  p_acrescimo_clima numeric default 0,
  p_agendado_para timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_status_loja jsonb;
  v_config public.loja_config%rowtype;
  v_delivery public.delivery_config%rowtype;
  v_pedidos_ativos integer;
  v_pedido_id uuid;
  v_sequencia integer;
  v_item jsonb;
  v_item_id uuid;
  v_adc jsonb;
  v_escolha jsonb;
  v_status_pedido public.tipo_status_pedido;
  v_dest_lat numeric;
  v_dest_lng numeric;
  v_distancia numeric;
  v_bairro jsonb;
  v_calc jsonb;
  v_taxa_piso numeric;
  v_modo text;
  v_subtotal_itens numeric;
  v_cupom public.cupons%rowtype;
  v_cupom_result jsonb;
  v_desconto_esperado numeric;
  v_cupom_efetivo uuid;
  v_total_esperado numeric;
  v_agendado timestamptz;
  v_min_encomenda timestamptz;
  v_modo_item text;
  v_prod_encomenda boolean;
begin
  v_min_encomenda := public.resolver_encomenda_itens(p_itens);
  v_agendado := case
    when v_min_encomenda is null then p_agendado_para
    when p_agendado_para is null then v_min_encomenda
    when v_min_encomenda > p_agendado_para then v_min_encomenda
    else p_agendado_para
  end;

  v_status_loja := public.loja_aberta_agora();

  if v_agendado is not null then
    if v_min_encomenda is not null then
      perform public.validar_retirada_encomenda(v_agendado);
    else
      perform public.validar_agendamento_delivery(v_agendado);
    end if;
  elsif not (v_status_loja->>'aberta')::boolean then
    raise exception 'LOJA_FECHADA: %',
      coalesce(v_status_loja->>'motivo', 'Loja fechada no momento.');
  end if;

  select * into v_config from public.loja_config where id = 1;
  if v_config.limite_pedidos_ativos is not null
     and coalesce(p_status_pagamento, '') <> 'aguardando'
     and v_agendado is null then
    select count(*) into v_pedidos_ativos
    from public.pedidos
    where status in ('pendente', 'em_producao')
      and coalesce(status_pagamento::text, 'nao_aplicavel') <> 'aguardando'
      and agendado_para is null;

    if v_pedidos_ativos >= v_config.limite_pedidos_ativos then
      raise exception 'LOJA_CHEIA: Estamos com muitos pedidos agora. Tente novamente em alguns minutos.';
    end if;
  end if;

  if p_itens is null or jsonb_array_length(p_itens) = 0 then
    raise exception 'Pedido sem itens.';
  end if;

  v_subtotal_itens := public.subtotal_itens_from_json(p_itens);

  if abs(coalesce(p_subtotal_itens, 0) - v_subtotal_itens) > 0.02 then
    raise exception 'SUBTOTAL_INVALIDO: Subtotal dos itens inconsistente.';
  end if;

  v_cupom_efetivo := public.validar_desconto_itens(
    p_itens,
    v_subtotal_itens,
    p_cupom_id,
    p_cliente_id,
    p_desconto,
    true
  );

  v_total_esperado := round(
    greatest(v_subtotal_itens - coalesce(p_desconto, 0), 0)
    + case
        when p_modalidade = 'entrega' then coalesce(p_taxa_entrega, 0)
        else 0
      end,
    2
  );

  if abs(coalesce(p_total, 0) - v_total_esperado) > 0.02 then
    raise exception 'TOTAL_INVALIDO: Total do pedido inconsistente (desconto só sobre itens, frete à parte).';
  end if;

  if p_modalidade not in ('entrega', 'retirada') then
    raise exception 'Modalidade inválida.';
  end if;

  if p_status_pagamento not in ('aguardando', 'pago', 'na_loja') then
    raise exception 'Status de pagamento inválido.';
  end if;

  if p_modalidade = 'entrega' then
    select * into v_delivery from public.delivery_config where id = 1;

    if not found or not coalesce(v_delivery.ativo, false) then
      raise exception 'DELIVERY_INDISPONIVEL: Entrega temporariamente indisponível.';
    end if;

    v_dest_lat := nullif(p_endereco_json->>'latitude', '')::numeric;
    v_dest_lng := nullif(p_endereco_json->>'longitude', '')::numeric;

    if v_dest_lat is null or v_dest_lng is null then
      raise exception 'FORA_AREA: Endereço sem localização. Busque o CEP novamente.';
    end if;

    v_modo := coalesce(v_delivery.modo_frete, 'distancia');

    if v_modo = 'bairro' then
      if v_delivery.loja_latitude is null or v_delivery.loja_longitude is null then
        raise exception 'DELIVERY_INDISPONIVEL: Loja sem coordenadas configuradas.';
      end if;

      v_bairro := public.localizar_bairro_frete(
        v_dest_lat::double precision,
        v_dest_lng::double precision
      );

      if v_bairro is null then
        raise exception 'FORA_AREA: Endereço fora dos bairros de entrega de Florianópolis.';
      end if;

      v_distancia := public.distancia_km_coords(
        v_delivery.loja_latitude::numeric,
        v_delivery.loja_longitude::numeric,
        v_dest_lat,
        v_dest_lng
      );

      if v_distancia is null then
        raise exception 'FORA_AREA: Não foi possível calcular a distância.';
      end if;

      v_calc := public.calcular_taxa_bairro_frete(
        (v_bairro->>'id')::uuid,
        v_distancia,
        v_subtotal_itens
      );

      if coalesce((v_calc->>'ok')::boolean, false) is not true then
        raise exception 'FORA_AREA: %', coalesce(v_calc->>'erro', 'Entrega indisponível neste endereço.');
      end if;

      v_taxa_piso := (v_calc->>'taxa')::numeric;

      if coalesce(p_taxa_entrega, 0) + 0.01 < v_taxa_piso then
        raise exception 'TAXA_INVALIDA: Taxa de entrega inconsistente para o bairro %.',
          coalesce(v_calc->>'bairro_nome', v_bairro->>'nome', '');
      end if;

      p_distancia_km := round(v_distancia, 3);

      p_endereco_json := coalesce(p_endereco_json, '{}'::jsonb)
        || jsonb_build_object(
          'bairro_oficial', v_calc->>'bairro_nome',
          'bairro_slug', v_bairro->>'slug',
          'bairro_id', v_bairro->>'id',
          'taxa_faixa', v_calc->>'taxa_faixa',
          'taxa_piso_sem_chuva', v_taxa_piso
        );
    else
      if v_delivery.loja_latitude is null or v_delivery.loja_longitude is null then
        raise exception 'DELIVERY_INDISPONIVEL: Loja sem coordenadas configuradas.';
      end if;

      v_distancia := public.distancia_km_coords(
        v_delivery.loja_latitude::numeric,
        v_delivery.loja_longitude::numeric,
        v_dest_lat,
        v_dest_lng
      );

      if v_distancia is null or v_distancia > v_delivery.raio_km then
        raise exception 'FORA_AREA: Endereço fora da área de entrega (máx. % km).',
          trim(to_char(v_delivery.raio_km, 'FM999990.99'));
      end if;

      p_distancia_km := round(v_distancia, 3);
    end if;
  end if;

  if p_status_pagamento = 'aguardando' then
    v_status_pedido := 'aguardando_pagamento'::public.tipo_status_pedido;
  else
    v_status_pedido := 'pendente'::public.tipo_status_pedido;
  end if;

  insert into public.pedidos (
    cliente_nome, cliente_celular, cliente_id, cupom_id, desconto_aplicado,
    status, origem, identificador, total, valor_total,
    modalidade, status_pagamento, taxa_entrega, subtotal_itens,
    desconto_frete, acrescimo_clima,
    cpf_nota, endereco_json, distancia_km, agendado_para
  ) values (
    trim(p_cliente_nome),
    nullif(p_cliente_celular, ''),
    p_cliente_id,
    v_cupom_efetivo,
    case when coalesce(p_desconto, 0) > 0 then p_desconto else null end,
    v_status_pedido,
    'delivery'::public.tipo_origem_pedido,
    p_identificador,
    p_total,
    p_valor_total,
    p_modalidade::public.tipo_modalidade_pedido,
    p_status_pagamento::public.tipo_status_pagamento,
    coalesce(p_taxa_entrega, 0),
    v_subtotal_itens,
    greatest(coalesce(p_desconto_frete, 0), 0),
    greatest(coalesce(p_acrescimo_clima, 0), 0),
    nullif(trim(coalesce(p_cpf_nota, '')), ''),
    p_endereco_json,
    p_distancia_km,
    v_agendado
  )
  returning id, sequencia_pedido into v_pedido_id, v_sequencia;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    select coalesce(encomenda_programada, false) into v_prod_encomenda
    from public.produtos where id = (v_item->>'produto_id')::uuid;

    v_modo_item := null;
    if v_prod_encomenda then
      v_modo_item := coalesce(
        nullif(trim(v_item->>'modo_encomenda'), ''),
        (public.calcular_disponibilidade_encomenda((v_item->>'produto_id')::uuid)->>'modo')
      );
      if v_modo_item not in ('pronto', 'encomenda') then
        raise exception 'ENCOMENDA_INDISPONIVEL: Produto indisponível.';
      end if;
    end if;

    insert into public.pedido_itens (
      pedido_id, produto_id, quantidade, preco_unitario, observacoes, modo_consumo, modo_encomenda
    ) values (
      v_pedido_id,
      (v_item->>'produto_id')::uuid,
      greatest((v_item->>'quantidade')::integer, 1),
      (v_item->>'preco_unitario')::numeric,
      nullif(trim(coalesce(v_item->>'observacoes', '')), ''),
      coalesce(v_item->>'modo_consumo', 'levar'),
      v_modo_item
    )
    returning id into v_item_id;

    for v_adc in select * from jsonb_array_elements(coalesce(v_item->'adicionais', '[]'::jsonb))
    loop
      insert into public.pedido_item_adicionais (
        pedido_item_id, adicional_id, preco_aplicado
      ) values (
        v_item_id,
        (v_adc->>'adicional_id')::uuid,
        (v_adc->>'preco_aplicado')::numeric
      );
    end loop;

    for v_escolha in select * from jsonb_array_elements(coalesce(v_item->'combo_escolhas', '[]'::jsonb))
    loop
      insert into public.pedido_item_combo_escolhas (
        pedido_item_id, grupo_id, produto_escolhido_id,
        nome_grupo, nome_produto, delta_preco
      ) values (
        v_item_id,
        (v_escolha->>'grupo_id')::uuid,
        (v_escolha->>'produto_escolhido_id')::uuid,
        v_escolha->>'nome_grupo',
        v_escolha->>'nome_produto',
        coalesce((v_escolha->>'delta_preco')::numeric, 0)
      );
    end loop;
  end loop;

  perform public.processar_pedido_pos_criacao(v_pedido_id, v_cupom_efetivo);

  if p_status_pagamento in ('pago', 'na_loja') then
    perform public.creditar_pontos_pedido(v_pedido_id);
  end if;

  return jsonb_build_object(
    'pedido_id', v_pedido_id,
    'sequencia_pedido', v_sequencia,
    'agendado_para', v_agendado
  );
end;
$$;

grant execute on function public.criar_pedido_delivery(
  text, text, uuid, uuid, numeric, text, numeric, numeric, jsonb,
  text, text, numeric, numeric, text, jsonb, numeric, numeric, numeric, timestamptz
) to anon, authenticated;
