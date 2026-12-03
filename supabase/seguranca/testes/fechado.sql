\i apoio
-- Roda SÓ com o fechamento aplicado (30-fechar.sql). A loja é "aberta" apenas dentro desta transação.
create or replace function public.loja_aberta_agora() returns jsonb language sql stable security definer set search_path = public as $$ select '{"aberta": true}'::jsonb $$;

create temp table fechadas (ordem int, nome text) on commit drop; -- ordem de apagar (filhas primeiro)
insert into fechadas values (1,'mensagens'),(2,'conversas'),(3,'pontos_extrato'),(4,'cliente_pontos'),(5,'pedido_cupons'),
  (6,'pedido_item_combo_escolhas'),(7,'pedido_item_adicionais'),(8,'pedido_itens'),(9,'pedidos'),(10,'cupons'),(11,'cliente_enderecos'),(12,'clientes'),
  (13,'precificacao_config'); -- não é dado de cliente: são as margens e o faturamento esperado da loja
grant select on fechadas to anon, authenticated;

insert into public.categorias (id, nome, slug) values ('80000000-0000-4000-8000-000000000001', 'T', 't-fechado');
insert into public.produtos (id, categoria_id, nome, preco, controlar_estoque) values ('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000001', 'Item T', 10, false);
insert into public.produtos (id, categoria_id, nome, preco, controlar_estoque, canal_evento, evento_dias_antecedencia)
  values ('80000000-0000-4000-8000-000000000006', '80000000-0000-4000-8000-000000000001', 'Caixa T', 10, false, true, 0);
delete from public.loja_horarios;
insert into public.loja_horarios (dia_semana, aberto, abre, fecha) select d, true, '00:00', '23:59' from generate_series(0, 6) d;
insert into public.produtos (id, categoria_id, nome, preco, controlar_estoque, colecao_evento)
  values ('80000000-0000-4000-8000-000000000007', '80000000-0000-4000-8000-000000000001', 'Natal T', 20, false, 'natal');
update public.natal_config set ativo = true, encerra_em = null, retirada_ate = now() + interval '30 days';
insert into public.adicionais (id, nome, preco) values ('80000000-0000-4000-8000-000000000003', 'Extra T', 1);
insert into public.clientes (id, celular, nome) values ('80000000-0000-4000-8000-0000000000aa', '11988880001', 'Olga');
insert into public.cliente_enderecos (cliente_id, cep, rua, numero, bairro, cidade, uf) values ('80000000-0000-4000-8000-0000000000aa','0','R','1','B','C','SP');
insert into public.pedidos (id, origem, identificador, cliente_id, cliente_nome, status, status_pagamento)
  values ('80000000-0000-4000-8000-0000000000b1','delivery','DELIVERY','80000000-0000-4000-8000-0000000000aa','Olga','aguardando_pagamento','aguardando');
-- pedido separado para o "voltar do pagamento": cancelar um pedido aguardando pagamento o apaga
insert into public.pedidos (id, origem, identificador, cliente_nome, status, status_pagamento)
  values ('80000000-0000-4000-8000-0000000000b9','delivery','DELIVERY','Volta','aguardando_pagamento','aguardando');
insert into public.pedido_itens (id, pedido_id, produto_id, quantidade, preco_unitario) values ('80000000-0000-4000-8000-000000000005','80000000-0000-4000-8000-0000000000b1','80000000-0000-4000-8000-000000000002',1,10);
insert into public.pedido_item_adicionais (pedido_item_id, adicional_id, preco_aplicado) values ('80000000-0000-4000-8000-000000000005','80000000-0000-4000-8000-000000000003',1);
insert into public.pedido_item_combo_escolhas (pedido_item_id, nome_grupo, nome_produto, delta_preco) values ('80000000-0000-4000-8000-000000000005','G','P',0);
insert into public.cupons (id, codigo, tipo, valor, ativo) values ('80000000-0000-4000-8000-0000000000c1','ABERTO-T','fixo',1,true);
insert into public.pedido_cupons (pedido_id, cupom_id, desconto) values ('80000000-0000-4000-8000-0000000000b1','80000000-0000-4000-8000-0000000000c1',1);
insert into public.cliente_pontos (cliente_id, saldo) values ('80000000-0000-4000-8000-0000000000aa', 10);
insert into public.pontos_extrato (cliente_id, pontos, tipo) values ('80000000-0000-4000-8000-0000000000aa', 10, 'credito');
insert into public.conversas (id, cliente_id) values ('80000000-0000-4000-8000-0000000000d1','80000000-0000-4000-8000-0000000000aa');
insert into public.mensagens (conversa_id, autor, corpo) values ('80000000-0000-4000-8000-0000000000d1','cliente','oi');
insert into auth.users (id, email) values ('80000000-0000-4000-9000-00000000000a', 'sem-cadastro@exemplo.test');
insert into public.precificacao_config (id) values (1) on conflict (id) do nothing; -- linha única

-- 1) visitante e logado sem papel: nada nas tabelas da lista
create function pg_temp.sem_acesso(quem text) returns void language plpgsql as $$
declare t record; n bigint; coluna text;
begin
  for t in select nome from fechadas order by ordem loop
    execute format('select count(*) from public.%I', t.nome) into n;
    perform pg_temp.confere(n = 0, quem || ' não lê ' || t.nome || ' (viu ' || n || ')');
    perform pg_temp.confere(pg_temp.falha(format('insert into public.%I default values', t.nome), '42501'), quem || ' não insere em ' || t.nome);
    coluna := case t.nome when 'pedido_cupons' then 'desconto' when 'cliente_pontos' then 'saldo' else 'id' end;
    execute format('update public.%I set %I = %I', t.nome, coluna, coluna);
    get diagnostics n = row_count;
    perform pg_temp.confere(n = 0, quem || ' não altera ' || t.nome);
    execute format('delete from public.%I', t.nome);
    get diagnostics n = row_count;
    perform pg_temp.confere(n = 0, quem || ' não apaga ' || t.nome);
  end loop;
end $$;
select pg_temp.como('visitante');
select pg_temp.sem_acesso('visitante');
select pg_temp.como('80000000-0000-4000-9000-00000000000a');
select pg_temp.sem_acesso('logado sem cadastro');

-- o site ANTIGO grava o cadastro direto antes de qualquer pedido: o erro precisa dizer o que fazer
select pg_temp.como('visitante');
do $$
declare c text; v_msg text;
begin
  foreach c in array array[
    $c$insert into public.clientes (celular, nome) values ('11988880009', 'Antigo')$c$,
    $c$insert into public.cliente_enderecos (cliente_id, cep, rua, numero, bairro, cidade, uf) values ('80000000-0000-4000-8000-0000000000aa','0','R','1','B','C','SP')$c$
  ] loop
    v_msg := '';
    begin execute c; exception when insufficient_privilege then v_msg := sqlerrm; end;
    perform pg_temp.confere(v_msg like '%Atualize a página%', 'site antigo recebe aviso de atualização (veio: ' || v_msg || ')');
  end loop;
end $$;

-- 2) funções antigas negadas a visitante e a logado sem papel
create function pg_temp.antigas_negadas(quem text) returns void language plpgsql as $$
declare c text;
begin
  foreach c in array array[
    $c$select public.buscar_meus_pedidos('11988880001')$c$,
    $c$select public.resgatar_pontos('80000000-0000-4000-8000-0000000000aa')$c$,
    $c$select public.anexar_cupons_pedido('80000000-0000-4000-8000-0000000000b1', '[]')$c$,
    $c$select public.incrementar_uso_cupom('80000000-0000-4000-8000-0000000000c1')$c$,
    $c$select public.validar_cupom('ABERTO-T', 10, null)$c$,
    $c$select public.salvar_push_subscription('https://x.exemplo.test/1','a','b',null,'80000000-0000-4000-8000-0000000000aa')$c$,
    $c$select public.criar_pedido_delivery('X','11988880001','80000000-0000-4000-8000-0000000000aa',null,0,'x',10,10,'[]','retirada','na_loja',0,10,null,null,null)$c$,
    $c$select public.criar_pedido_completo('X','11988880001','80000000-0000-4000-8000-0000000000aa',null,0,'mesa','x',10,10,'[]')$c$,
    $c$select public.criar_pedido_evento('X','11988880001','80000000-0000-4000-8000-0000000000aa','X','',current_date,'12:00',50,'x','[]',0,0,0)$c$,
    $c$select public.criar_pedido_natal('X','11988880001','80000000-0000-4000-8000-0000000000aa','X','',current_date,'12:00',50,'[]')$c$
  ] loop
    perform pg_temp.confere(pg_temp.falha(c, '42501'), quem || ' negado: ' || split_part(c, '(', 1));
  end loop;
end $$;
select pg_temp.antigas_negadas('logado sem cadastro');
select pg_temp.como('visitante');
select pg_temp.antigas_negadas('visitante');

-- 3) a loja continua vendendo sem login: pedido com cupom, conferência de cupom, aviso e voltar do pagamento
create temp table feito (r jsonb) on commit drop;
grant select, insert on feito to anon, authenticated;
do $$
declare r jsonb;
begin
  perform pg_temp.confere((public.validar_cupom_publico('ABERTO-T', 10, '11988880002') ->> 'ok')::boolean, 'confere cupom');
  r := public.criar_pedido_completo_publico('Pia Mesa', '11988880002', '80000000-0000-4000-8000-0000000000c1', 1, 'mesa', 'Mesa 1', 9, 10,
    '[{"produto_id":"80000000-0000-4000-8000-000000000002","quantidade":1,"preco_unitario":10,"modo_consumo":"loja"}]', null,
    '[{"cupom_id":"80000000-0000-4000-8000-0000000000c1","desconto":1}]');
  insert into feito values (r);
  perform pg_temp.confere(public.obter_pedido_publico((r ->> 'pedido_id')::uuid) is not null, 'acompanha pelo id');
  perform public.salvar_push_pedido_publico('https://push.exemplo.test/f', 'a', 'b', (r ->> 'pedido_id')::uuid);
  r := public.criar_pedido_delivery_publico('Rui Retira', '11988880003', null, 0, 'RETIRADA', 10, 10,
    '[{"produto_id":"80000000-0000-4000-8000-000000000002","quantidade":1,"preco_unitario":10,"modo_consumo":"levar"}]',
    'retirada', 'na_loja', 0, 10, null, null, null);
  perform pg_temp.confere(r ? 'pedido_id', 'delivery com retirada');
  perform pg_temp.confere(public.abrir_conversa_publica((r ->> 'pedido_id')::uuid) is not null, 'abre o chat');
  perform pg_temp.confere(public.criar_pedido_delivery_publico('Sol Cupom', '11988880004', '80000000-0000-4000-8000-0000000000c1', 1, 'RETIRADA', 9, 9,
    '[{"produto_id":"80000000-0000-4000-8000-000000000002","quantidade":1,"preco_unitario":10,"modo_consumo":"levar"}]',
    'retirada', 'na_loja', 0, 10, null, null, null, p_cupons => '[{"cupom_id":"80000000-0000-4000-8000-0000000000c1","desconto":1}]') ? 'pedido_id', 'delivery com cupom');
  perform pg_temp.confere(public.criar_pedido_evento_publico('Tia Evento', '11988880005', 'Tia', '', (now() at time zone 'America/Sao_Paulo')::date + 3,
    '12:00', 50, 'Evento', '[{"produto_id":"80000000-0000-4000-8000-000000000006","quantidade":1,"preco_unitario":10}]', 0, 10, 10) ? 'pedido_id', 'encomenda de evento');
  perform pg_temp.confere(public.criar_pedido_natal_publico('Ivo Natal', '11988880006', 'Ivo', '', public.proximo_dia_retirada(now(), 2),
    '12:00', 50, '[{"produto_id":"80000000-0000-4000-8000-000000000007","quantidade":1}]') ? 'pedido_id', 'encomenda de Natal');
  perform pg_temp.confere(public.cancelar_pedido_delivery_aguardando('80000000-0000-4000-8000-0000000000b9'), 'voltar do pagamento cancela o aguardando');
end $$;

-- 4) o que o visitante executa é EXATAMENTE esta lista (funções do projeto com poderes elevados)
select pg_temp.dono();
do $$
declare
  previstas text[] := array[
    -- leitura e escrita do cliente sem login, pela chave do pedido ou da conversa
    'abrir_conversa_publica','cupom_retorno_do_pedido','enviar_mensagem_publica','listar_mensagens_publicas','listar_pedidos_publicos',
    'marcar_conversa_lida_cliente','obter_pedido_publico','resumo_conversa_publica',
    'criar_pedido_completo_publico','criar_pedido_delivery_publico','criar_pedido_evento_publico','criar_pedido_natal_publico',
    'salvar_push_pedido_publico','validar_cupom_publico',
    'cancelar_pedido_delivery_aguardando','expirar_pedidos_delivery_padrao',
    -- cardápio, frete, horários e encomendas
    'caixas_evento_reservadas','calcular_delta_combo_opcao','calcular_disponibilidade_encomenda','calcular_disponibilidade_encomenda_lote',
    'calcular_ramo_encomenda','calcular_taxa_bairro_frete','encomendas_consumidas_no_dia','encomendas_restantes_no_dia','listar_bairros_frete_geojson',
    'localizar_bairro_frete','loja_aberta_agora','modo_encomenda_por_agendamento','produto_disponivel_ifood','proximo_dia_loja_aberta','proximo_dia_retirada','entrar_celular_cpf',
    'regra_encomenda_produto','resolver_encomenda_itens','taxa_minima_bairro_frete','validar_agendamento_delivery',
    'validar_horario_funcionamento_loja','validar_retirada_encomenda','eh_admin',
    -- do painel: recusam quem não é administrador (conferido abaixo)
    'ajustar_estoque_insumo','atualizar_taxa_bairro_frete','finalizar_lista_compras','marcar_conversa_lida_admin'];
  sobrando text; faltando text;
begin
  with atuais as (
    select distinct p.proname::text as nome from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
       and has_function_privilege('anon', p.oid, 'execute')
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e'))
  select (select string_agg(nome, ', ') from atuais where nome <> all (previstas)),
         (select string_agg(x, ', ') from unnest(previstas) x where x not in (select nome from atuais))
    into sobrando, faltando;
  perform pg_temp.confere(sobrando is null, 'visitante executa além do previsto: ' || coalesce(sobrando, ''));
  perform pg_temp.confere(faltando is null, 'deixou de executar: ' || coalesce(faltando, ''));
end $$;
select pg_temp.confere(not exists (
  select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
     and has_function_privilege('anon', p.oid, 'execute') and pg_get_function_arguments(p.oid) ~ '\mp_cliente(_id)?\M'),
  'nenhuma função de visitante recebe id de cadastro');
select pg_temp.como('visitante');
do $$
declare c text;
begin
  foreach c in array array[
    'select public.ajustar_estoque_insumo(gen_random_uuid(), 1)', 'select public.finalizar_lista_compras(gen_random_uuid())',
    'select public.marcar_conversa_lida_admin(''80000000-0000-4000-8000-0000000000d1'')'] loop
    perform pg_temp.confere(pg_temp.falha(c, 'P0001') or pg_temp.falha(c, '42501'), 'visitante recusado: ' || c);
  end loop;
end $$;

-- 5) o painel (administrador) continua com tudo
select pg_temp.dono();
create temp table total (nome text, n bigint) on commit drop;
do $$ declare t record; n bigint;
begin for t in select nome from fechadas loop execute format('select count(*) from public.%I', t.nome) into n; insert into total values (t.nome, n); end loop; end $$;
grant select on total to authenticated;
select pg_temp.como('admin');
do $$
declare t record; n bigint;
begin
  for t in select * from total loop
    execute format('select count(*) from public.%I', t.nome) into n;
    perform pg_temp.confere(n = t.n and n > 0, 'admin lê tudo em ' || t.nome);
  end loop;
  insert into public.cupons (codigo, tipo, valor) values ('ADM-T', 'fixo', 1);
  insert into public.mensagens (conversa_id, autor, corpo) values ('80000000-0000-4000-8000-0000000000d1', 'admin', 'resposta');
  update public.pedidos set status = 'pronto' where id = '80000000-0000-4000-8000-0000000000b1';
  update public.clientes set nome = 'Olga Editada' where id = '80000000-0000-4000-8000-0000000000aa';
  perform public.marcar_conversa_lida_admin('80000000-0000-4000-8000-0000000000d1');
  -- a tela de precificação grava com "inserir ou atualizar" na linha única
  insert into public.precificacao_config (id, faturamento_esperado_mensal) values (1, 1234)
    on conflict (id) do update set faturamento_esperado_mensal = excluded.faturamento_esperado_mensal;
  perform pg_temp.confere((select faturamento_esperado_mensal from public.precificacao_config) = 1234, 'admin grava a precificação');
  perform pg_temp.confere(public.criar_pedido_completo(p_cliente_nome => 'Balcão', p_cliente_celular => '11988880001',
    p_cliente_id => '80000000-0000-4000-8000-0000000000aa', p_cupom_id => null, p_desconto => 0, p_origem => 'balcao',
    p_identificador => 'Balcão', p_total => 10, p_valor_total => 10,
    p_itens => '[{"produto_id":"80000000-0000-4000-8000-000000000002","quantidade":1,"preco_unitario":10,"modo_consumo":"loja"}]') ? 'pedido_id', 'admin lança pedido de balcão');
  perform pg_temp.confere(public.criar_pedido_delivery('Fone', '11988880001', '80000000-0000-4000-8000-0000000000aa', null, 0, 'RETIRADA', 10, 10,
    '[{"produto_id":"80000000-0000-4000-8000-000000000002","quantidade":1,"preco_unitario":10,"modo_consumo":"levar"}]',
    'retirada', 'pago', 0, 10, null, null, null) ? 'pedido_id', 'admin lança delivery já pago');
  for t in select nome from fechadas order by ordem loop
    execute format('delete from public.%I', t.nome);
    get diagnostics n = row_count;
    perform pg_temp.confere(n > 0, 'admin apaga em ' || t.nome);
  end loop;
end $$;

select pg_temp.dono();
select 'fechado: ok';
rollback;
