-- Etapa 2, passo "somar": regras de cupom para o checkout sem login.
-- Decisão do Lucas: o cupom de RETORNO vale pelo código (como um vale), uso único, código longo. Assim ninguém
-- descobre o celular de uma pessoa testando números num cupom dela. Qualquer OUTRO cupom exclusivo passa a
-- exigir o login do dono no site novo, e a resposta ao visitante não depende do celular.
begin;

do $$
declare v_def text;
begin
  if to_regprocedure('public.chamador_confiavel()') is null then
    raise exception 'Aplique antes a etapa 1 (01-contencao.sql). Nada foi alterado.';
  end if;
  if to_regprocedure('public.validar_cupom_regra(text,numeric,uuid)') is not null then
    raise exception 'As regras de cupom da etapa 2 já existem. Nada foi alterado.';
  end if;
  select pg_get_functiondef('public.gerar_cupom_retorno_ao_entregue()'::regprocedure) into v_def;
  if (length(v_def) - length(replace(v_def, '1, 6));', ''))) / length('1, 6));') <> 1 then
    raise exception 'O gerador de cupom de retorno não está como esperado. Nada foi alterado.';
  end if;
  -- código com 10 caracteres sorteados: 15 no total, o limite do campo de cupom do site
  execute replace(v_def, '1, 6));', '1, 10));');
end $$;

-- ao portador: só o cupom de retorno gerado pelo sistema, com o código longo. Os curtos já emitidos não entram.
create function public.cupom_ao_portador(c public.cupons) returns boolean
language sql immutable set search_path = public as $$
  select c.pedido_origem_id is not null and c.limite_uso is not distinct from 1 and c.codigo ~ '^VOLTA[0-9A-F]{10}$'
$$;

-- a regra atual segue intacta, agora interna; no nome antigo, só a troca de quem é "o cliente" do vale
alter function public.validar_cupom(text, numeric, uuid) rename to validar_cupom_regra;
revoke all on function public.validar_cupom_regra(text, numeric, uuid) from public, anon, authenticated;

create function public.validar_cupom(p_codigo text, p_subtotal numeric, p_cliente_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dono uuid;
begin
  select c.cliente_id into v_dono from public.cupons c
   where upper(c.codigo) = upper(trim(p_codigo)) and public.cupom_ao_portador(c) limit 1;
  return public.validar_cupom_regra(p_codigo, p_subtotal, coalesce(v_dono, p_cliente_id));
end $$;
revoke all on function public.validar_cupom(text, numeric, uuid) from public;
grant execute on function public.validar_cupom(text, numeric, uuid) to public, anon, authenticated, service_role;

-- INTERNA: cupom exclusivo que não é ao portador só vale para o dono LOGADO. p_proprio = cadastro de quem está
-- logado (nulo para visitante). Nunca compara com o celular digitado.
create function public.cupom_exige_login(c public.cupons, p_proprio uuid) returns boolean
language sql stable set search_path = public as $$
  select c.cliente_id is not null and not public.cupom_ao_portador(c) and c.cliente_id is distinct from p_proprio
$$;

revoke all on function public.cupom_ao_portador(public.cupons), public.cupom_exige_login(public.cupons, uuid)
  from public, anon, authenticated;

commit;
select 'regras de cupom criadas' as resultado;
