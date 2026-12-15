#!/bin/bash
# Roda os testes de permissão e horário no banco (supabase/tests/permissoes_e_horarios.sql).
# Nada fica gravado: o teste termina com um erro proposital que desfaz tudo.
# Precisa de um token da Management API do Supabase em SUPABASE_ACCESS_TOKEN
# (na sessão do Claude o ambiente injeta a credencial e o valor pode ser qualquer um).
set -euo pipefail
cd "$(dirname "$0")/.."
PROJETO=ofmfgrwtrpuoihajenia
resposta=$(jq -Rs '{query: .}' supabase/tests/permissoes_e_horarios.sql | curl -s -X POST \
  "https://api.supabase.com/v1/projects/$PROJETO/database/query" \
  -H 'Content-Type: application/json' -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN:-x}" --data-binary @-)
linha=$(printf '%s' "$resposta" | grep -o 'RESULTADO: [^\\]*' || true)
if [ -z "$linha" ]; then echo "Erro ao rodar os testes: $resposta"; exit 1; fi
echo "$linha"
case "$linha" in *FALHAS*) exit 1 ;; esac
