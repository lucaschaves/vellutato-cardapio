#!/usr/bin/env bash
# O 30-fechar.sql deve RECUSAR um banco diferente do conferido. Só no Supabase LOCAL, com o fechamento desfeito.
# Cria a diferença, tenta fechar, desfaz a diferença. Uso: bash testes/travas.sh
set -euo pipefail
cd "$(dirname "$0")/.."
sql() { docker exec -i supabase_db_vellutato-legado-teste psql -U postgres -d postgres -q -At -v ON_ERROR_STOP=1 "$@"; }
[ "$(sql -c "select to_regnamespace('fechamento_backup') is null")" = t ] || { echo "desfaça o fechamento antes (39)"; exit 1; }
falhas=0

tentar() { # nome, preparar, limpar, trecho esperado na recusa
  sql -c "$2"
  local saida; saida="$(bash testes/rodar.sh 30-fechar.sql 2>&1 || true)"
  if echo "$saida" | grep -q "fechamento aplicado"; then
    echo "FALHOU: $1 — fechou mesmo assim"; falhas=1
    bash testes/rodar.sh 39-desfazer-fechar.sql >/dev/null 2>&1 || echo "ATENÇÃO: não consegui desfazer"
  elif echo "$saida" | grep -q "$4"; then echo "ok: $1"
  else echo "FALHOU: $1 — recusou por outro motivo: $(echo "$saida" | grep ERROR | head -1)"; falhas=1
  fi
  sql -c "$3"
}

tentar "função de visitante que não está na lista" \
  "create function public.zz_so_na_producao(p_celular text) returns text language sql security definer set search_path = public as 'select nome from public.clientes where celular = p_celular'" \
  "drop function public.zz_so_na_producao(text)" "zz_so_na_producao"
tentar "função de logado que recebe id de cadastro" \
  "create function public.zz_por_cadastro(p_cliente_id uuid) returns int language sql security definer set search_path = public as 'select 1'; revoke execute on function public.zz_por_cadastro(uuid) from public, anon; grant execute on function public.zz_por_cadastro(uuid) to authenticated" \
  "drop function public.zz_por_cadastro(uuid)" "zz_por_cadastro"
tentar "assinatura diferente de uma função que será envolvida" \
  "alter function public.resgatar_pontos(uuid) rename to zz_resgatar_original; create function public.resgatar_pontos(p_cliente_id uuid, p_extra int default 0) returns jsonb language sql security definer set search_path = public as \$\$ select '{}'::jsonb \$\$" \
  "drop function public.resgatar_pontos(uuid, int); alter function public.zz_resgatar_original(uuid) rename to resgatar_pontos" "resgatar_pontos"

[ "$falhas" = 0 ] && echo "travas: ok" || { echo "travas: com falhas"; exit 1; }
