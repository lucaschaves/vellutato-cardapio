-- Natal/Eventos: a página pública do pedido precisa mostrar "entrada paga / falta pagar na retirada".
-- obter_pedido_publico passa a devolver `evento_financeiro` (só os valores; nada de nome de quem retira etc.).
-- Só recria a função se ela já existir (criada por supabase/seguranca/10-somar-pedidos.sql); mantém os mesmos grants.
do $mig$
begin
  if to_regprocedure('public.obter_pedido_publico(uuid)') is null
     or to_regprocedure('public.montar_pedido_publico(public.pedidos)') is null then
    raise notice 'obter_pedido_publico ausente: aplique antes seguranca/10-somar-pedidos.sql e rode esta migration de novo.';
    return;
  end if;
  execute $f$
    create or replace function public.obter_pedido_publico(p_pedido_id uuid) returns jsonb
    language sql stable security definer set search_path = public as $body$
      select public.montar_pedido_publico(p) || jsonb_build_object(
               'endereco_json', case when p.criado_em >= now() - interval '30 days' then p.endereco_json end,
               'evento_financeiro', case when p.origem = 'evento' then jsonb_build_object(
                  'percentual_entrada', p.evento_json -> 'percentual_entrada',
                  'valor_entrada', p.evento_json -> 'valor_entrada',
                  'valor_restante', p.evento_json -> 'valor_restante') end)
        from public.pedidos p where p.id = p_pedido_id
    $body$
  $f$;
end
$mig$;
