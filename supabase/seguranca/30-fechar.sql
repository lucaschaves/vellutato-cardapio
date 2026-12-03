-- ETAPA 2 — FECHAMENTO. Só aqui a exposição dos dados dos clientes acaba. Fecha junto a leitura pública das
-- margens e do faturamento esperado da loja (precificacao_config).
-- NÃO APLICAR antes de: (1) 10 a 14 aplicados; (2) Edge Functions publicadas; (3) site NOVO no ar e conferido
-- em TODOS os totens, tablets e PWAs (a versão antiga para de funcionar). Fora do horário, com backup recente
-- e o 39-desfazer-fechar.sql aberto ao lado. Tudo numa transação: se uma conferência falhar, nada muda.
begin;
-- mexer em regra trava a tabela: se houver transação longa em andamento, desiste em 5 s em vez de deixar a loja
-- inteira na fila. Se aparecer "lock timeout", nada mudou: espere um momento e rode de novo.
set local lock_timeout = '5s';

-- 0. Conferências antes de mexer -----------------------------------------------------------------------
create function pg_temp.tabelas() returns text[] language sql as $$
  select array['clientes','cliente_enderecos','conversas','mensagens','cliente_pontos','pontos_extrato','pedidos',
               'pedido_itens','pedido_item_adicionais','pedido_item_combo_escolhas','pedido_cupons','cupons',
               'precificacao_config'] $$;
-- regra que só deixa passar o administrador (nas duas formas em que o Postgres a escreve)
create function pg_temp.so_admin(q text) returns boolean language sql as $$
  select q in ('eh_admin()', '( SELECT eh_admin() AS eh_admin)') $$;

do $$
declare t text; f record;
begin
  if to_regnamespace('fechamento_backup') is not null then
    raise exception 'O fechamento já foi aplicado (schema fechamento_backup existe). Nada foi alterado.';
  end if;
  if to_regprocedure('public.obter_pedido_publico(uuid)') is null or to_regprocedure('public.meus_cliente_ids()') is null
     or to_regprocedure('public.abrir_conversa_publica(uuid)') is null or to_regprocedure('public.validar_cupom_regra(text,numeric,uuid)') is null
     or to_regprocedure('public.conferir_cupons_checkout(uuid,jsonb,jsonb,uuid)') is null then
    raise exception 'Aplique antes o passo "somar" (10 a 14). Nada foi alterado.';
  end if;
  for f in select * from (values ('criar_pedido_delivery'), ('criar_pedido_completo'), ('criar_pedido_evento'), ('criar_pedido_natal'), ('resgatar_pontos'),
      ('validar_cupom'), ('validar_desconto_itens'), ('incrementar_uso_cupom'), ('anexar_cupons_pedido'),
      ('salvar_push_subscription'), ('buscar_meus_pedidos')) v (nome) loop
    if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = f.nome) <> 1 then
      raise exception 'Função % ausente ou repetida: não aplicar. Nada foi alterado.', f.nome;
    end if;
  end loop;
  -- as três que ganham versão nova são recriadas com a assinatura escrita aqui: precisa ser exatamente a atual
  if to_regprocedure('public.criar_pedido_delivery(text,text,uuid,uuid,numeric,text,numeric,numeric,jsonb,text,text,numeric,numeric,text,jsonb,numeric,numeric,numeric,timestamptz)') is null then
    raise exception 'criar_pedido_delivery tem assinatura diferente da conferida: não aplicar. Nada foi alterado.';
  end if;
  if to_regprocedure('public.criar_pedido_completo(text,text,uuid,uuid,numeric,text,text,numeric,numeric,jsonb,timestamptz)') is null then
    raise exception 'criar_pedido_completo tem assinatura diferente da conferida: não aplicar. Nada foi alterado.';
  end if;
  if to_regprocedure('public.resgatar_pontos(uuid)') is null then
    raise exception 'resgatar_pontos tem assinatura diferente da conferida: não aplicar. Nada foi alterado.';
  end if;
  -- sem regra própria de administrador, o painel pararia quando as regras abertas saíssem
  foreach t in array pg_temp.tabelas() loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and cmd = 'ALL'
                    and pg_temp.so_admin(qual) and pg_temp.so_admin(with_check)) then
      raise exception 'A tabela % não tem regra completa de administrador: não aplicar. Nada foi alterado.', t;
    end if;
  end loop;
end $$;

-- 1. Cópia do estado atual, para o 39 (schema fora da API) ----------------------------------------------
create schema fechamento_backup;
revoke all on schema fechamento_backup from public;

-- saem: toda regra dessas tabelas que não seja do administrador nem as de dono criadas na etapa 2
create table fechamento_backup.politicas as
  select tablename, policyname, permissive, roles, cmd, qual, with_check from pg_policies
   where schemaname = 'public' and tablename = any (pg_temp.tabelas()) and policyname not like 'etapa2\_%'
     and not (coalesce(pg_temp.so_admin(qual), qual is null) and coalesce(pg_temp.so_admin(with_check), with_check is null)
              and coalesce(qual, with_check) is not null);
-- mudam: regras de administrador avaliadas linha a linha (passam a ser avaliadas uma vez por consulta)
create table fechamento_backup.admin_por_linha as
  select tablename, policyname, qual, with_check from pg_policies
   where schemaname = 'public' and (qual = 'eh_admin()' or with_check = 'eh_admin()');
create table fechamento_backup.funcoes as
  select p.oid::regprocedure::text as assinatura, p.proname::text as nome,
         has_function_privilege('anon', p.oid, 'execute') as anon,
         has_function_privilege('authenticated', p.oid, 'execute') as autenticado,
         exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                  where a.grantee = 0 and a.privilege_type = 'EXECUTE') as publico
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('criar_pedido_delivery', 'criar_pedido_completo',
     'criar_pedido_evento', 'criar_pedido_natal', 'resgatar_pontos', 'validar_cupom', 'validar_desconto_itens', 'incrementar_uso_cupom',
     'anexar_cupons_pedido', 'salvar_push_subscription', 'buscar_meus_pedidos');
create table fechamento_backup.envelopes as
  select p.proname::text as nome, pg_get_functiondef(p.oid) as definicao from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('criar_pedido_delivery_publico', 'criar_pedido_completo_publico');

-- 2. Regras --------------------------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select * from fechamento_backup.admin_por_linha loop
    execute format('alter policy %I on public.%I%s%s', r.policyname, r.tablename,
      case when r.qual = 'eh_admin()' then ' using ((select public.eh_admin()))' else '' end,
      case when r.with_check = 'eh_admin()' then ' with check ((select public.eh_admin()))' else '' end);
  end loop;
  for r in select tablename, policyname from fechamento_backup.politicas loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 3. Funções antigas -------------------------------------------------------------------------------------
-- Só uso interno ou do site antigo: ninguém de fora. As chamadas de DENTRO do banco continuam, porque partem
-- de funções que rodam como dono. (Pôr conferência de quem chama dentro delas derrubaria o checkout novo.)
do $$
declare r record;
begin
  for r in select assinatura from fechamento_backup.funcoes
            where nome not in ('criar_pedido_delivery', 'criar_pedido_completo', 'resgatar_pontos') loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.assinatura);
    execute format('grant execute on function %s to service_role', r.assinatura);
  end loop;
  -- ainda usadas por quem está de fora (painel; dono dos pontos): a original vira "_interno"
  for r in select assinatura, nome from fechamento_backup.funcoes
            where nome in ('criar_pedido_delivery', 'criar_pedido_completo', 'resgatar_pontos') loop
    execute format('alter function %s rename to %I', r.assinatura, r.nome || '_interno');
    execute format('revoke execute on function %s from public, anon, authenticated',
      replace(r.assinatura, r.nome || '(', r.nome || '_interno('));
  end loop;
end $$;

-- o checkout sem login passa a chamar as internas
do $$
declare r record; v_alvo text; v_nova text;
begin
  for r in select * from fechamento_backup.envelopes loop
    v_alvo := 'public.' || replace(r.nome, '_publico', '') || '(';
    if (length(r.definicao) - length(replace(r.definicao, v_alvo, ''))) / length(v_alvo) <> 1 then
      raise exception 'A função % não chama a esperada exatamente uma vez. Nada foi alterado.', r.nome;
    end if;
    v_nova := replace(r.definicao, v_alvo, 'public.' || replace(r.nome, '_publico', '') || '_interno(');
    execute v_nova;
  end loop;
end $$;

-- nos nomes antigos, versões que conferem quem chama
create function public.criar_pedido_delivery(
  p_cliente_nome text, p_cliente_celular text, p_cliente_id uuid, p_cupom_id uuid, p_desconto numeric, p_identificador text,
  p_total numeric, p_valor_total numeric, p_itens jsonb, p_modalidade text, p_status_pagamento text, p_taxa_entrega numeric,
  p_subtotal_itens numeric, p_cpf_nota text, p_endereco_json jsonb, p_distancia_km numeric,
  p_desconto_frete numeric default 0, p_acrescimo_clima numeric default 0, p_agendado_para timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.chamador_confiavel() then
    raise exception 'Atualize a página para fazer o pedido.' using errcode = '42501';
  end if;
  return public.criar_pedido_delivery_interno(p_cliente_nome, p_cliente_celular, p_cliente_id, p_cupom_id, p_desconto,
    p_identificador, p_total, p_valor_total, p_itens, p_modalidade, p_status_pagamento, p_taxa_entrega, p_subtotal_itens,
    p_cpf_nota, p_endereco_json, p_distancia_km, p_desconto_frete, p_acrescimo_clima, p_agendado_para);
end $$;

create function public.criar_pedido_completo(
  p_cliente_nome text, p_cliente_celular text, p_cliente_id uuid, p_cupom_id uuid, p_desconto numeric, p_origem text,
  p_identificador text, p_total numeric, p_valor_total numeric, p_itens jsonb,
  p_agendado_para timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.chamador_confiavel() then
    raise exception 'Atualize a página para fazer o pedido.' using errcode = '42501';
  end if;
  return public.criar_pedido_completo_interno(p_cliente_nome, p_cliente_celular, p_cliente_id, p_cupom_id, p_desconto,
    p_origem, p_identificador, p_total, p_valor_total, p_itens, p_agendado_para);
end $$;

create function public.resgatar_pontos(p_cliente_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.chamador_confiavel() and not exists (select 1 from public.meus_cliente_ids() i where i = p_cliente_id) then
    raise exception 'Estes pontos não são da sua conta.' using errcode = '42501';
  end if;
  return public.resgatar_pontos_interno(p_cliente_id);
end $$;

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
            and proname in ('criar_pedido_delivery', 'criar_pedido_completo', 'resgatar_pontos') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- 4. Aviso para o site ANTIGO (totem, tablet ou PWA sem atualizar): o primeiro comando dele é gravar o cadastro
-- direto. O gatilho roda antes da regra por linha, e a mensagem diz o que fazer. As funções internas do
-- pedido (que rodam como dono do banco) e quem tem login não passam por aqui.
create function public.etapa2_aviso_site_antigo() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'anon' then
    raise exception 'Atualize a página para continuar.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.etapa2_aviso_site_antigo() from public, anon, authenticated;
create trigger etapa2_aviso_site_antigo before insert or update on public.clientes
  for each row execute function public.etapa2_aviso_site_antigo();
create trigger etapa2_aviso_site_antigo before insert or update on public.cliente_enderecos
  for each row execute function public.etapa2_aviso_site_antigo();

-- 5. Conferência final, dentro da transação -------------------------------------------------------------
do $$
declare v_sobrou text;
begin
  select string_agg(tablename || '.' || policyname, ', ') into v_sobrou from pg_policies
   where schemaname = 'public' and tablename = any (pg_temp.tabelas())
     and (roles && array['anon', 'public']::name[] or coalesce(qual, '') = 'true' or coalesce(with_check, '') = 'true');
  if v_sobrou is not null then
    raise exception 'Sobraram regras abertas: %. Nada foi alterado.', v_sobrou;
  end if;
  select string_agg(p.proname, ', ') into v_sobrou from pg_proc p
   where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
     and p.proname in (select nome from fechamento_backup.funcoes union select nome || '_interno' from fechamento_backup.funcoes);
  if v_sobrou is not null then
    raise exception 'Visitante ainda executa: %. Nada foi alterado.', v_sobrou;
  end if;

  -- o banco pode ter funções que o de teste não tem: com poderes elevados, visitante só executa as conferidas
  select string_agg(distinct p.proname::text, ', ') into v_sobrou from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
     and has_function_privilege('anon', p.oid, 'execute')
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
     and p.proname <> all (array[
       'abrir_conversa_publica','cupom_retorno_do_pedido','enviar_mensagem_publica','listar_mensagens_publicas','listar_pedidos_publicos',
       'marcar_conversa_lida_cliente','obter_pedido_publico','resumo_conversa_publica',
       'criar_pedido_completo_publico','criar_pedido_delivery_publico','criar_pedido_evento_publico','criar_pedido_natal_publico',
       'salvar_push_pedido_publico','validar_cupom_publico',
       'cancelar_pedido_delivery_aguardando','expirar_pedidos_delivery_padrao',
       'caixas_evento_reservadas','calcular_delta_combo_opcao','calcular_disponibilidade_encomenda','calcular_disponibilidade_encomenda_lote',
       'calcular_ramo_encomenda','calcular_taxa_bairro_frete','encomendas_consumidas_no_dia','encomendas_restantes_no_dia','listar_bairros_frete_geojson',
       'localizar_bairro_frete','loja_aberta_agora','modo_encomenda_por_agendamento','produto_disponivel_ifood','proximo_dia_loja_aberta','proximo_dia_retirada','entrar_celular_cpf',
       'regra_encomenda_produto','resolver_encomenda_itens','taxa_minima_bairro_frete','validar_agendamento_delivery',
       'validar_horario_funcionamento_loja','validar_retirada_encomenda','eh_admin',
       -- do painel: recusam por dentro quem não é administrador
       'ajustar_estoque_insumo','atualizar_taxa_bairro_frete','finalizar_lista_compras','marcar_conversa_lida_admin']);
  if v_sobrou is not null then
    raise exception 'Função fora da lista que o visitante executa: %. Analisar antes de fechar. Nada foi alterado.', v_sobrou;
  end if;
  -- e quem só tem login não pode ter função que aceite cadastro ou celular, fora as que conferem quem chama
  select string_agg(distinct p.proname::text, ', ') into v_sobrou from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
     and has_function_privilege('authenticated', p.oid, 'execute')
     and pg_get_function_identity_arguments(p.oid) ~* '(cliente|celular|telefone)'
     and p.proname <> all (array['criar_pedido_delivery','criar_pedido_completo','resgatar_pontos',
       'criar_pedido_delivery_publico','criar_pedido_completo_publico','criar_pedido_evento_publico','criar_pedido_natal_publico',
       'validar_cupom_publico','entrar_celular_cpf']);
  if v_sobrou is not null then
    raise exception 'Quem tem login executa função com cadastro ou celular: %. Analisar antes de fechar. Nada foi alterado.', v_sobrou;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
select 'fechamento aplicado' as resultado;
