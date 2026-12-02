-- Natal: produto de Natal só entra em pedido pela página de Natal (criar_pedido_natal, origem 'evento').
-- O checkout normal do delivery (origem 'delivery') não confere coleção, encerramento, prazo nem o limite de 24/12,
-- então o banco recusa ali. Mesa, balcão, totem e iFood (equipe) seguem livres.
-- O pedido é gravado antes dos itens (criar_pedido_delivery), então o gatilho já enxerga a origem.

create or replace function public.natal_somente_pelo_checkout()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.produto_id is not null
     and exists (select 1 from public.produtos pr where pr.id = new.produto_id and pr.colecao_evento = 'natal')
     and exists (select 1 from public.pedidos pe where pe.id = new.pedido_id and pe.origem::text = 'delivery') then
    raise exception 'PRODUTO_INVALIDO: Este produto de Natal só pode ser pedido pela página de Natal.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke all on function public.natal_somente_pelo_checkout() from public, anon, authenticated;

drop trigger if exists natal_somente_pelo_checkout on public.pedido_itens;
create trigger natal_somente_pelo_checkout
  before insert on public.pedido_itens
  for each row execute function public.natal_somente_pelo_checkout();
