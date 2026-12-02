-- Etapa 2, passo "somar": leitura de pedido para quem não tem login. Não remove nada.
-- A chave de acesso é o id do pedido (uuid aleatório). Nunca devolve CPF, e-mail, celular inteiro nem o cadastro.
begin;

do $$
begin
  if to_regprocedure('public.chamador_confiavel()') is null then
    raise exception 'Aplique antes a etapa 1 (01-contencao.sql). Nada foi alterado.';
  end if;
  if to_regprocedure('public.obter_pedido_publico(uuid)') is not null then
    raise exception 'As funções de pedido da etapa 2 já existem. Nada foi alterado.';
  end if;
end $$;

-- sem estes índices, cada consulta pública (e cada regra de dono) varre a tabela inteira.
-- A criação trava gravações por instantes: aplicar fora do horário de funcionamento.
create index if not exists etapa2_idx_pedido_itens_pedido on public.pedido_itens (pedido_id);
create index if not exists etapa2_idx_item_adicionais_item on public.pedido_item_adicionais (pedido_item_id);
create index if not exists etapa2_idx_pedidos_cliente on public.pedidos (cliente_id);

-- formato comum; interna: ninguém de fora executa
create function public.montar_pedido_publico(p public.pedidos) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'sequencia_pedido', p.sequencia_pedido, 'status', p.status, 'origem', p.origem,
    'modalidade', p.modalidade, 'status_pagamento', p.status_pagamento, 'identificador', p.identificador,
    'cliente_nome', split_part(btrim(p.cliente_nome), ' ', 1),
    'cliente_celular_final', right(regexp_replace(coalesce(p.cliente_celular, ''), '\D', '', 'g'), 4),
    'total', p.total, 'valor_total', p.valor_total, 'taxa_entrega', p.taxa_entrega,
    'subtotal_itens', p.subtotal_itens, 'desconto_aplicado', p.desconto_aplicado, 'agendado_para', p.agendado_para,
    'criado_em', p.criado_em, 'tracking_url', p.tracking_url,
    'pedido_itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'produto_id', i.produto_id, 'quantidade', i.quantidade, 'preco_unitario', i.preco_unitario,
        'observacoes', i.observacoes, 'modo_consumo', i.modo_consumo,
        'produtos', (select jsonb_build_object('nome', pr.nome, 'imagem_url', pr.imagem_url, 'preco', pr.preco,
            'preco_promocional', pr.preco_promocional, 'em_promocao', pr.em_promocao, 'disponibilidade', pr.disponibilidade,
            'controlar_estoque', pr.controlar_estoque, 'quantidade_estoque', pr.quantidade_estoque)
          from public.produtos pr where pr.id = i.produto_id),
        'pedido_item_adicionais', coalesce((
          select jsonb_agg(jsonb_build_object('adicional_id', a.adicional_id, 'preco_aplicado', a.preco_aplicado,
              'adicionais', (select jsonb_build_object('nome', ad.nome) from public.adicionais ad where ad.id = a.adicional_id)) order by a.id)
            from public.pedido_item_adicionais a where a.pedido_item_id = i.id), '[]'::jsonb),
        'pedido_item_combo_escolhas', coalesce((
          select jsonb_agg(jsonb_build_object('grupo_id', e.grupo_id, 'produto_escolhido_id', e.produto_escolhido_id,
              'nome_grupo', e.nome_grupo, 'nome_produto', e.nome_produto, 'delta_preco', e.delta_preco) order by e.criado_em, e.id)
            from public.pedido_item_combo_escolhas e where e.pedido_item_id = i.id), '[]'::jsonb)
      ) order by i.criado_em, i.id)
      from public.pedido_itens i where i.pedido_id = p.id), '[]'::jsonb))
$$;

create function public.obter_pedido_publico(p_pedido_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.montar_pedido_publico(p) || jsonb_build_object(
           'endereco_json', case when p.criado_em >= now() - interval '30 days' then p.endereco_json end)
         || case when p.origem = 'evento' then jsonb_build_object('evento_financeiro', jsonb_build_object(
              'percentual_entrada', p.evento_json -> 'percentual_entrada',
              'valor_entrada', p.evento_json -> 'valor_entrada',
              'valor_restante', p.evento_json -> 'valor_restante')) else '{}'::jsonb end
    from public.pedidos p where p.id = p_pedido_id
$$;

create function public.listar_pedidos_publicos(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(cardinality(p_ids), 0) > 40 then
    raise exception 'No máximo 40 pedidos por consulta.' using errcode = '22023';
  end if;
  return coalesce((select jsonb_agg(public.montar_pedido_publico(p) order by p.criado_em desc, p.id)
                     from public.pedidos p where p.id = any (p_ids)), '[]'::jsonb);
end $$;

create function public.cupom_retorno_do_pedido(p_pedido_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('codigo', c.codigo, 'validade', c.validade, 'ativo',
           coalesce(c.ativo, false)
           and (c.limite_uso is null or coalesce(c.usos, 0) < c.limite_uso)
           and (c.validade is null or c.validade >= now()))
    from public.cupons c
   where c.pedido_origem_id = p_pedido_id
   order by c.created_at desc limit 1
$$;

revoke all on function public.montar_pedido_publico(public.pedidos) from public, anon, authenticated;
revoke all on function public.obter_pedido_publico(uuid), public.listar_pedidos_publicos(uuid[]),
  public.cupom_retorno_do_pedido(uuid) from public;
grant execute on function public.obter_pedido_publico(uuid), public.listar_pedidos_publicos(uuid[]),
  public.cupom_retorno_do_pedido(uuid) to anon, authenticated, service_role;

commit;
select 'funções de pedido criadas' as resultado;
