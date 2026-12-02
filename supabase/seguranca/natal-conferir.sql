-- Natal: conferência do banco. SOMENTE LEITURA (só SELECT): não altera nada.
-- Cole no SQL Editor do Supabase e rode. Resultado: uma linha por item, "OK" ou "FALTA".
-- Rode depois das migrations do Natal (veja NATAL-DEPLOY.md). Tudo precisa estar OK antes de publicar o site.
-- Pode rodar quantas vezes quiser, a qualquer momento.

with
tem as (
  select
    to_regclass('public.natal_categorias') is not null                                   as t_categorias,
    to_regclass('public.natal_config') is not null                                       as t_config,
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'produtos'
               and column_name = 'colecao_evento')                                       as c_colecao,
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'produtos'
               and column_name = 'natal_categoria_id')                                   as c_categoria
),
-- contagens só são calculadas se a tabela/coluna existe (senão ficam nulas, sem erro)
valores as (
  select
    case when c_colecao then
      (xpath('/row/c/text()', query_to_xml(
        'select count(*) as c from public.produtos where colecao_evento = ''natal''',
        false, true, '')))[1]::text::int
    end as produtos_natal,
    case when t_categorias then
      (xpath('/row/c/text()', query_to_xml(
        'select count(*) as c from public.natal_categorias', false, true, '')))[1]::text::int
    end as categorias,
    case when t_config then
      (xpath('/row/v/text()', query_to_xml(
        'select ''ativo='' || coalesce(ativo::text, ''?'') || ''; encerra_em='' || coalesce(encerra_em::text, ''(vazio)'') as v from public.natal_config limit 1',
        false, true, '')))[1]::text
    end as config
  from tem
)
select ordem, item, situacao, detalhe
from (
  select 1 as ordem, 'Tabela natal_categorias' as item,
         case when t_categorias then 'OK' else 'FALTA' end as situacao, '' as detalhe from tem
  union all select 2, 'Tabela natal_config',
         case when t_config then 'OK' else 'FALTA' end, '' from tem
  union all select 3, 'Coluna produtos.colecao_evento',
         case when c_colecao then 'OK' else 'FALTA' end, '' from tem
  union all select 4, 'Coluna produtos.natal_categoria_id',
         case when c_categoria then 'OK' else 'FALTA' end, '' from tem
  union all select 5, 'Função proximo_dia_retirada (prazo de retirada)',
         case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.proname = 'proximo_dia_retirada')
              then 'OK' else 'FALTA' end, ''
  union all select 6, 'Função criar_pedido_natal',
         case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.proname = 'criar_pedido_natal')
              then 'OK' else 'FALTA' end, ''
  union all select 7, 'Função criar_pedido_natal_publico (pedido pela internet)',
         case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.proname = 'criar_pedido_natal_publico')
              then 'OK' else 'FALTA' end, ''
  union all select 8, 'Função cliente_do_checkout (vem do seguranca/14-somar-checkout.sql)',
         case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.proname = 'cliente_do_checkout')
              then 'OK' else 'FALTA' end, ''
  union all select 9, 'Função natal_somente_pelo_checkout (trava do checkout normal)',
         case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.proname = 'natal_somente_pelo_checkout')
              then 'OK' else 'FALTA' end, ''
  union all select 10, 'Gatilho natal_somente_pelo_checkout em pedido_itens',
         case when exists (select 1 from pg_trigger t
                            where t.tgname = 'natal_somente_pelo_checkout'
                              and t.tgrelid = to_regclass('public.pedido_itens')
                              and not t.tgisinternal)
              then 'OK' else 'FALTA' end, ''
  union all select 11, 'obter_pedido_publico mostra entrada/restante (evento_financeiro)',
         case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.proname = 'obter_pedido_publico'
                              and pg_get_functiondef(p.oid) ilike '%evento_financeiro%')
              then 'OK' else 'FALTA' end, ''
  union all select 12, 'Produtos de Natal cadastrados (esperado 13; rode o seed uma vez)',
         case when produtos_natal = 13 then 'OK'
              when produtos_natal is null then 'FALTA' else 'ATENCAO' end,
         coalesce('encontrados: ' || produtos_natal, 'coluna colecao_evento ausente') from valores
  union all select 13, 'Categorias de Natal (esperado 3)',
         case when categorias = 3 then 'OK'
              when categorias is null then 'FALTA' else 'ATENCAO' end,
         coalesce('encontradas: ' || categorias, 'tabela ausente') from valores
  union all select 14, 'Configuração do Natal (informativo; antes de ligar deve ser ativo=false)',
         case when config is not null then 'OK' else 'FALTA' end,
         coalesce(config, 'tabela natal_config ausente') from valores
) r
order by ordem;
