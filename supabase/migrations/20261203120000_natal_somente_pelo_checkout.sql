-- Natal: produto de Natal só entra em pedido pela página de Natal (criar_pedido_natal: origem 'evento' com
-- evento_json.colecao = 'natal').
-- O checkout normal do delivery (origem 'delivery') e o pedido de Eventos (criar_pedido_evento: origem 'evento' sem a
-- marca de Natal) não conferem coleção, encerramento, prazo nem o limite de 24/12, e o de Eventos ainda confia no preço
-- enviado pelo cliente; então o banco recusa nos dois. Mesa, balcão, totem e iFood (equipe) seguem livres.
-- O pedido é gravado antes dos itens (criar_pedido_delivery, criar_pedido_evento, criar_pedido_natal), então o
-- gatilho já enxerga a origem e o evento_json.

create or replace function public.natal_somente_pelo_checkout()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_origem text;
  v_colecao text;
begin
  if new.produto_id is null
     or not exists (select 1 from public.produtos pr where pr.id = new.produto_id and pr.colecao_evento = 'natal') then
    return new;
  end if;

  select pe.origem::text, coalesce(pe.evento_json->>'colecao', '')
    into v_origem, v_colecao
  from public.pedidos pe
  where pe.id = new.pedido_id;

  if v_origem = 'delivery' then
    raise exception 'PRODUTO_INVALIDO: Este produto de Natal só pode ser pedido pela página de Natal.'
      using errcode = 'P0001';
  end if;
  if v_origem = 'evento' and v_colecao <> 'natal' then
    raise exception 'PRODUTO_INVALIDO: Produto de Natal só pode ser pedido pela página de Natal.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke all on function public.natal_somente_pelo_checkout() from public, anon, authenticated;

drop trigger if exists natal_somente_pelo_checkout on public.pedido_itens;
create trigger natal_somente_pelo_checkout
  before insert on public.pedido_itens
  for each row execute function public.natal_somente_pelo_checkout();
