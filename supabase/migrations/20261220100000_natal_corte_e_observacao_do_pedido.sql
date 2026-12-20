-- Natal: pedido até as 17h retira no dia seguinte a partir das 14:30; dia 31 das 10h às 14h.
-- Delivery: observação do pedido. Pode rodar mais de uma vez. Aplicar depois de 20261214120000.

alter table public.natal_config add column if not exists corte_hora time;
alter table public.natal_config add column if not exists hora_minima time;
alter table public.natal_config add column if not exists horarios_dia jsonb not null default '{}'::jsonb;

update public.natal_config
   set corte_hora = '17:00',
       hora_minima = '14:30',
       horarios_dia = horarios_dia || '{"2026-12-31": {"abre": "10:00", "fecha": "14:00"}}'::jsonb,
       retirada_ate = '2026-12-31 14:00:00-03'
 where id;

create or replace function public.criar_pedido_natal(
  p_cliente_nome text,
  p_cliente_celular text,
  p_cliente_id uuid,
  p_quem_retira text,
  p_cpf text,
  p_data_retirada date,
  p_horario text,
  p_percentual_entrada integer,
  p_itens jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.natal_config%rowtype;
  -- pedido lançado pela equipe no painel: pode fora do prazo e depois do encerramento
  v_loja boolean := coalesce(current_setting('app.natal_loja', true), '') = 'on' and public.eh_admin();
  v_hora time;
  v_aberto boolean;
  v_abre time;
  v_fecha time;
  v_minimo date;
  v_especial jsonb;
  v_retirada timestamptz;
  v_item jsonb;
  v_prod record;
  v_qtd integer;
  v_adc_json jsonb;
  v_adc_ids uuid[];
  v_adc_lista jsonb;
  v_adc_total numeric;
  v_adc_n integer;
  v_normal jsonb := '[]'::jsonb;
  v_total numeric := 0;
  v_entrada numeric;
  v_id uuid;
  v_seq integer;
  v_item_id uuid;
  v_adc jsonb;
  v_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  select * into v_cfg from public.natal_config where id;
  if not found or (not v_cfg.ativo and not v_loja) then
    raise exception 'NATAL_INATIVO: As encomendas de Natal não estão abertas.';
  end if;
  if not v_loja and v_cfg.encerra_em is not null and now() > v_cfg.encerra_em then
    raise exception 'ENCERRADO: As encomendas de Natal foram encerradas.';
  end if;

  if p_percentual_entrada is null or p_percentual_entrada not in (50, 100) then
    raise exception 'PAGAMENTO_INVALIDO: Escolha 50%% ou 100%%.';
  end if;
  if p_data_retirada is null then
    raise exception 'DATA_INVALIDA: Informe uma data de retirada válida.';
  end if;
  if p_horario is null or p_horario !~ '^([01]\d|2[0-3]):[0-5]\d$' then
    raise exception 'FORA_HORARIO: Informe o horário da retirada.';
  end if;
  v_hora := p_horario::time;

  -- prazo: N dias em que a loja abre, depois do dia da compra
  -- com horário de corte: pediu até lá, retira no próximo dia aberto; depois, um dia mais tarde
  v_minimo := case
    when v_loja then (now() at time zone 'America/Sao_Paulo')::date
    when v_cfg.corte_hora is null then public.proximo_dia_retirada(now(), v_cfg.dias_uteis_prazo)
    else public.proximo_dia_retirada(now(),
      case when (now() at time zone 'America/Sao_Paulo')::time > v_cfg.corte_hora then 2 else 1 end)
  end;
  -- horário especial de uma data (vale no lugar do horário semanal, inclusive o último horário)
  v_especial := v_cfg.horarios_dia -> to_char(p_data_retirada, 'YYYY-MM-DD');
  if p_data_retirada < v_minimo then
    raise exception 'PRAZO_INVALIDO: A retirada mais cedo é em %.', to_char(v_minimo, 'DD/MM');
  end if;

  -- limite da retirada (data e hora; no último dia, até o horário configurado, inclusive)
  v_retirada := (p_data_retirada + v_hora) at time zone 'America/Sao_Paulo';
  if v_retirada > v_cfg.retirada_ate then
    raise exception 'PRAZO_INVALIDO: As retiradas de Natal vão até % às %.',
      to_char(v_cfg.retirada_ate at time zone 'America/Sao_Paulo', 'DD/MM'),
      to_char(v_cfg.retirada_ate at time zone 'America/Sao_Paulo', 'HH24:MI');
  end if;

  -- dia aberto e horário dentro do funcionamento (mesma regra de criar_pedido_evento)
  select h.aberto, h.abre::time, h.fecha::time
    into v_aberto, v_abre, v_fecha
  from public.loja_horarios h
  where h.dia_semana = extract(dow from p_data_retirada)::int;

  if v_especial is not null then
    v_aberto := true;
    v_abre := (v_especial ->> 'abre')::time;
    v_fecha := (v_especial ->> 'fecha')::time;
  end if;

  if v_aberto is null or not v_aberto then
    raise exception 'FORA_HORARIO: A loja não abre neste dia.';
  end if;

  if not v_loja and v_especial is null and v_cfg.hora_minima is not null
     and p_data_retirada = v_minimo and v_hora < v_cfg.hora_minima then
    raise exception 'PRAZO_INVALIDO: Em % a retirada começa às %.',
      to_char(v_minimo, 'DD/MM'), to_char(v_cfg.hora_minima, 'HH24:MI');
  end if;

  if v_abre < v_fecha then
    if v_hora < v_abre or v_hora > v_fecha or (v_especial is null and v_hora = v_fecha) then
      raise exception 'FORA_HORARIO: Escolha um horário entre % e %.',
        to_char(v_abre, 'HH24:MI'), to_char(v_fecha, 'HH24:MI');
    end if;
  elsif v_hora < v_abre and v_hora >= v_fecha then
    raise exception 'FORA_HORARIO: Escolha um horário dentro do funcionamento da loja.';
  end if;

  if v_retirada <= now() then
    raise exception 'FORA_HORARIO: Esse horário já passou.';
  end if;

  -- itens: confere tudo e calcula os preços ANTES de gravar
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'ITENS_VAZIOS: Adicione ao menos um item.';
  end if;

  for v_item in select value from jsonb_array_elements(p_itens)
  loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item->>'produto_id', '') !~ v_uuid then
      raise exception 'PRODUTO_INVALIDO: Um dos itens não é do cardápio de Natal.';
    end if;

    select p.id, p.nome, p.preco, p.ativo, p.colecao_evento
      into v_prod
    from public.produtos p
    where p.id = (v_item->>'produto_id')::uuid;

    if not found or v_prod.colecao_evento <> 'natal' or not coalesce(v_prod.ativo, false) or v_prod.preco is null then
      raise exception 'PRODUTO_INVALIDO: Um dos itens não é do cardápio de Natal.';
    end if;

    if coalesce(v_item->>'quantidade', '') !~ '^[1-9]\d{0,3}$' then
      raise exception 'QUANTIDADE_INVALIDA: Quantidade inválida para %.', v_prod.nome;
    end if;
    v_qtd := (v_item->>'quantidade')::integer;

    -- adicionais: lista de ids, só os ligados ao produto; repetidos contam uma vez
    v_adc_json := coalesce(v_item->'adicionais', '[]'::jsonb);
    if jsonb_typeof(v_adc_json) = 'null' then
      v_adc_json := '[]'::jsonb;
    end if;
    if jsonb_typeof(v_adc_json) <> 'array' then
      raise exception 'ADICIONAL_INVALIDO: Adicional inválido para %.', v_prod.nome;
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_adc_json) x
      where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ v_uuid
    ) then
      raise exception 'ADICIONAL_INVALIDO: Adicional inválido para %.', v_prod.nome;
    end if;

    select coalesce(array_agg(distinct x::uuid), '{}')
      into v_adc_ids
    from jsonb_array_elements_text(v_adc_json) x;

    select count(*), coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'preco', a.preco)), '[]'::jsonb),
           coalesce(sum(a.preco), 0)
      into v_adc_n, v_adc_lista, v_adc_total
    from public.adicionais a
    where a.id = any (v_adc_ids)
      and a.disponivel
      and exists (select 1 from public.produto_adicionais pa where pa.produto_id = v_prod.id and pa.adicional_id = a.id);

    if v_adc_n <> cardinality(v_adc_ids) then
      raise exception 'ADICIONAL_INVALIDO: Um dos adicionais não vale para %.', v_prod.nome;
    end if;

    v_total := v_total + (v_prod.preco + v_adc_total) * v_qtd;
    v_normal := v_normal || jsonb_build_array(jsonb_build_object(
      'produto_id', v_prod.id,
      'quantidade', v_qtd,
      'preco', v_prod.preco,
      'observacoes', nullif(left(btrim(coalesce(v_item->>'observacoes', '')), 500), ''),
      'adicionais', v_adc_lista
    ));
  end loop;

  v_total := round(v_total, 2);
  v_entrada := round(v_total * p_percentual_entrada / 100.0, 2);

  insert into public.pedidos (
    cliente_nome,
    cliente_celular,
    cliente_id,
    identificador,
    origem,
    modalidade,
    status,
    status_pagamento,
    subtotal_itens,
    desconto_aplicado,
    taxa_entrega,
    total,
    valor_total,
    cpf_nota,
    agendado_para,
    evento_json
  ) values (
    trim(p_cliente_nome),
    nullif(regexp_replace(coalesce(p_cliente_celular, ''), '\D', '', 'g'), ''),
    p_cliente_id,
    'Natal',
    'evento',
    'retirada',
    'aguardando_pagamento',
    'aguardando',
    v_total,
    0,
    0,
    v_total,
    v_total,
    nullif(regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g'), ''),
    v_retirada,
    jsonb_build_object(
      'colecao', 'natal',
      'percentual_entrada', p_percentual_entrada,
      'quem_retira', trim(p_quem_retira),
      'data_retirada', p_data_retirada,
      'horario', p_horario,
      'valor_entrada', v_entrada,
      'valor_restante', v_total - v_entrada
    )
  )
  returning id, sequencia_pedido into v_id, v_seq;

  for v_item in select value from jsonb_array_elements(v_normal)
  loop
    insert into public.pedido_itens (
      pedido_id, produto_id, quantidade, preco_unitario, observacoes, modo_consumo, modo_encomenda
    ) values (
      v_id,
      (v_item->>'produto_id')::uuid,
      (v_item->>'quantidade')::integer,
      (v_item->>'preco')::numeric,
      v_item->>'observacoes',
      'levar',
      'encomenda'
    )
    returning id into v_item_id;

    for v_adc in select value from jsonb_array_elements(v_item->'adicionais')
    loop
      insert into public.pedido_item_adicionais (pedido_item_id, adicional_id, preco, preco_aplicado)
      values (v_item_id, (v_adc->>'id')::uuid, (v_adc->>'preco')::numeric, (v_adc->>'preco')::numeric);
    end loop;
  end loop;

  return jsonb_build_object(
    'pedido_id', v_id,
    'sequencia_pedido', v_seq,
    'total', v_total,
    'valor_entrada', v_entrada
  );
end;
$$;

alter table public.pedidos add column if not exists observacao_pedido text;

-- Cria o pedido pelo caminho de sempre e grava a observação na mesma transação (a cozinha já recebe com ela).
create or replace function public.criar_pedido_delivery_observado(p_args jsonb, p_observacao text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_pedido jsonb;
begin
  v_pedido := public.criar_pedido_delivery_publico(
    p_cliente_nome => p_args ->> 'p_cliente_nome',
    p_cliente_celular => p_args ->> 'p_cliente_celular',
    p_cupom_id => (p_args ->> 'p_cupom_id')::uuid,
    p_desconto => (p_args ->> 'p_desconto')::numeric,
    p_identificador => p_args ->> 'p_identificador',
    p_total => (p_args ->> 'p_total')::numeric,
    p_valor_total => (p_args ->> 'p_valor_total')::numeric,
    p_itens => nullif(p_args -> 'p_itens', 'null'::jsonb),
    p_modalidade => p_args ->> 'p_modalidade',
    p_status_pagamento => p_args ->> 'p_status_pagamento',
    p_taxa_entrega => (p_args ->> 'p_taxa_entrega')::numeric,
    p_subtotal_itens => (p_args ->> 'p_subtotal_itens')::numeric,
    p_cpf_nota => p_args ->> 'p_cpf_nota',
    p_endereco_json => nullif(p_args -> 'p_endereco_json', 'null'::jsonb),
    p_distancia_km => (p_args ->> 'p_distancia_km')::numeric,
    p_desconto_frete => (p_args ->> 'p_desconto_frete')::numeric,
    p_acrescimo_clima => (p_args ->> 'p_acrescimo_clima')::numeric,
    p_agendado_para => (p_args ->> 'p_agendado_para')::timestamptz,
    p_email => p_args ->> 'p_email',
    p_cupons => nullif(p_args -> 'p_cupons', 'null'::jsonb));
  update public.pedidos
     set observacao_pedido = nullif(left(btrim(coalesce(p_observacao, '')), 300), '')
   where id = (v_pedido ->> 'pedido_id')::uuid;
  return v_pedido;
end $$;

revoke all on function public.criar_pedido_delivery_observado(jsonb, text) from public;
grant execute on function public.criar_pedido_delivery_observado(jsonb, text) to anon, authenticated, service_role;
