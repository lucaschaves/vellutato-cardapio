-- Etapa 2, passo "somar": chat de quem não tem login. A chave é o id da conversa (uuid aleatório).
-- marcar_conversa_lida_cliente continua pública. Não remove nada.
begin;

do $$
begin
  if to_regprocedure('public.chamador_confiavel()') is null then
    raise exception 'Aplique antes a etapa 1 (01-contencao.sql). Nada foi alterado.';
  end if;
  if to_regprocedure('public.abrir_conversa_publica(uuid)') is not null then
    raise exception 'As funções de chat da etapa 2 já existem. Nada foi alterado.';
  end if;
end $$;

-- O chat só existe depois de um pedido: a chave é o id do PEDIDO e o cadastro sai dele (nunca do navegador).
-- Sempre cria conversa NOVA: devolver a existente entregaria as mensagens de outra pessoa ligada ao cadastro.
create function public.abrir_conversa_publica(p_pedido_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_cliente uuid; v_id uuid;
begin
  select cliente_id into v_cliente from public.pedidos where id = p_pedido_id;
  if v_cliente is null then
    raise exception 'Não foi possível abrir a conversa.' using errcode = 'P0002';
  end if;
  -- fila por pedido, para o limite valer com aberturas simultâneas
  perform pg_advisory_xact_lock(hashtextextended(p_pedido_id::text, 0));
  if (select count(*) from public.conversas
       where pedido_id = p_pedido_id and criado_em > now() - interval '1 hour') >= 5 then
    raise exception 'Muitas conversas abertas para este pedido. Tente mais tarde.' using errcode = '54000';
  end if;
  insert into public.conversas (cliente_id, pedido_id, status) values (v_cliente, p_pedido_id, 'aberta')
  returning id into v_id;
  return v_id;
end $$;

-- até 100 mensagens em ordem: sem p_depois, as mais novas; com p_depois, as seguintes a esse horário
create function public.listar_mensagens_publicas(p_conversa_id uuid, p_depois timestamptz default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(m) order by m.criado_em, m.id), '[]'::jsonb)
    from (select id, conversa_id, autor, corpo, criado_em, lida_admin, lida_cliente
            from public.mensagens
           where conversa_id = p_conversa_id and (p_depois is null or criado_em > p_depois)
           order by case when p_depois is null then criado_em end desc, criado_em, id
           limit 100) m
$$;

create function public.enviar_mensagem_publica(p_conversa_id uuid, p_texto text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_texto text := btrim(coalesce(p_texto, ''), E' \t\r\n');
  v_id uuid;
begin
  if char_length(v_texto) not between 1 and 1000 then
    raise exception 'A mensagem precisa ter de 1 a 1000 caracteres.' using errcode = '22023';
  end if;
  -- trava a conversa para o limite valer também com envios simultâneos
  perform 1 from public.conversas where id = p_conversa_id and status = 'aberta' for update;
  if not found then
    raise exception 'Conversa indisponível.' using errcode = 'P0002';
  end if;
  if (select count(*) from public.mensagens
       where conversa_id = p_conversa_id and autor = 'cliente' and criado_em > now() - interval '1 minute') >= 20 then
    raise exception 'Muitas mensagens em sequência. Aguarde um minuto.' using errcode = '54000';
  end if;
  insert into public.mensagens (conversa_id, autor, corpo) values (p_conversa_id, 'cliente', v_texto)
    returning id into v_id;
  update public.conversas set ultimo_mensagem_em = now() where id = p_conversa_id;
  return v_id;
end $$;

create function public.resumo_conversa_publica(p_conversa_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', status, 'pedido_id', pedido_id, 'nao_lidas_cliente', coalesce(nao_lidas_cliente_count, 0))
    from public.conversas where id = p_conversa_id
$$;

revoke all on function public.abrir_conversa_publica(uuid), public.listar_mensagens_publicas(uuid, timestamptz),
  public.enviar_mensagem_publica(uuid, text), public.resumo_conversa_publica(uuid) from public;
grant execute on function public.abrir_conversa_publica(uuid), public.listar_mensagens_publicas(uuid, timestamptz),
  public.enviar_mensagem_publica(uuid, text), public.resumo_conversa_publica(uuid) to anon, authenticated, service_role;

commit;
select 'funções de chat criadas' as resultado;
