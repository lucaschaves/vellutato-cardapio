#!/usr/bin/env bash
# Roda arquivos SQL no Supabase LOCAL de teste (contêiner Docker). Nunca na produção.
# Uso: bash rodar.sh arquivo.sql [outro.sql ...]
set -euo pipefail
CONTEINER=supabase_db_vellutato-legado-teste
AQUI="$(cd "$(dirname "$0")" && pwd)"
for arquivo in "$@"; do
  echo "== $(basename "$arquivo")"
  # os testes começam com "\i apoio", resolvido aqui porque o psql roda dentro do contêiner
  awk -v apoio="$AQUI/apoio.sql" '$0 == "\\i apoio" { while ((getline l < apoio) > 0) print l; next } { print }' "$arquivo" |
    docker exec -i "$CONTEINER" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -At
done
