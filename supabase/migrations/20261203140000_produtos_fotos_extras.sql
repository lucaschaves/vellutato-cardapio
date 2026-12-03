-- Fotos adicionais do produto (a capa continua em imagem_url): até 3, num total de 4.
-- Só acrescenta; pode ser rodada de novo.
alter table public.produtos
  add column if not exists fotos_extras text[] not null default '{}';

alter table public.produtos drop constraint if exists produtos_fotos_extras_max;
alter table public.produtos
  add constraint produtos_fotos_extras_max check (cardinality(fotos_extras) <= 3);

notify pgrst, 'reload schema';
