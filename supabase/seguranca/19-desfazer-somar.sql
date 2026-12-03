-- Desfaz o passo "somar" (10 a 14). Remove só o que eles criaram; nenhum dado é apagado.
-- Cadastros, conversas e mensagens criados pelas funções permanecem.
-- NÃO rode se o site novo já estiver no ar: ele depende destas funções.
begin;

do $$
declare r record;
begin
  -- depois do fechamento, desfazer o "somar" tiraria o acesso do painel e quebraria o site novo
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'pedidos' and cmd = 'SELECT' and qual = 'true') then
    raise exception 'O fechamento está aplicado: desfaça-o primeiro (39-desfazer-fechar.sql). Nada foi alterado.';
  end if;

  for r in select tablename, policyname from pg_policies where schemaname = 'public' and policyname like 'etapa2\_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

drop index if exists public.etapa2_idx_pedido_itens_pedido, public.etapa2_idx_item_adicionais_item,
  public.etapa2_idx_pedidos_cliente;
drop trigger if exists etapa2_proteger_vinculo on public.clientes;
drop function if exists public.etapa2_proteger_vinculo();
-- checkout (14)
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('criar_pedido_delivery_publico', 'criar_pedido_completo_publico', 'criar_pedido_evento_publico',
                      'criar_pedido_natal_publico', -- (migration do Natal) depende de cliente_do_checkout
                      'validar_cupom_publico', 'salvar_push_pedido_publico', 'cliente_do_checkout', 'cadastro_logado',
                      'conferir_cupons_checkout') loop
    execute format('drop function %s', f);
  end loop;
end $$;
-- cupons (13): devolve a regra ao nome original, com as permissões originais, e o gerador ao código curto.
-- Cupons de retorno com código longo já emitidos continuam existindo, mas voltam a exigir o cadastro do dono.
do $$
begin
  if to_regprocedure('public.validar_cupom_regra(text,numeric,uuid)') is not null then
    drop function public.validar_cupom(text, numeric, uuid);
    alter function public.validar_cupom_regra(text, numeric, uuid) rename to validar_cupom;
    grant execute on function public.validar_cupom(text, numeric, uuid) to public, anon, authenticated, service_role;
    execute replace(pg_get_functiondef('public.gerar_cupom_retorno_ao_entregue()'::regprocedure), '1, 10));', '1, 6));');
  end if;
end $$;
drop function if exists public.cupom_exige_login(public.cupons, uuid);
drop function if exists public.cupom_ao_portador(public.cupons);
drop function if exists public.meus_cliente_ids();
drop function if exists public.registrar_cliente_pedido(text, text, text);
drop function if exists public.obter_pedido_publico(uuid);
drop function if exists public.listar_pedidos_publicos(uuid[]);
drop function if exists public.cupom_retorno_do_pedido(uuid);
drop function if exists public.montar_pedido_publico(public.pedidos);
drop function if exists public.abrir_conversa_publica(uuid);
drop function if exists public.listar_mensagens_publicas(uuid, timestamptz);
drop function if exists public.enviar_mensagem_publica(uuid, text);
drop function if exists public.resumo_conversa_publica(uuid);

commit;
select 'passo somar desfeito' as resultado;
