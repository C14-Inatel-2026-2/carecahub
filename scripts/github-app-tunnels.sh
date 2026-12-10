#!/usr/bin/env bash

set -euo pipefail

api_port="${1:-3000}"
web_port="${2:-5173}"

if ! command -v cloudflared >/dev/null 2>&1; then
  echo 'cloudflared não foi encontrado no PATH.' >&2
  echo 'Instale-o e execute este script novamente.' >&2
  exit 1
fi

log_directory="$(mktemp -d)"
api_log="$log_directory/api.log"
web_log="$log_directory/web.log"

cleanup() {
  kill "${api_pid:-}" "${web_pid:-}" 2>/dev/null || true
  wait "${api_pid:-}" "${web_pid:-}" 2>/dev/null || true
  rm -rf "$log_directory"
}

trap cleanup EXIT INT TERM

cloudflared tunnel --no-autoupdate --url "http://localhost:$api_port" >"$api_log" 2>&1 &
api_pid=$!

cloudflared tunnel --no-autoupdate --url "http://localhost:$web_port" >"$web_log" 2>&1 &
web_pid=$!

tunnel_url() {
  local log_file="$1"

  for _ in {1..60}; do
    local url
    url="$(grep -Eo 'https://[-a-z0-9]+\.trycloudflare\.com' "$log_file" | head -n 1 || true)"
    if [[ -n "$url" ]]; then
      printf '%s' "$url"
      return 0
    fi

    sleep 1
  done

  return 1
}

echo 'Abrindo túneis temporários do Cloudflare…'

if ! api_url="$(tunnel_url "$api_log")"; then
  echo "Não foi possível obter a URL pública da API. Consulte: $api_log" >&2
  exit 1
fi

if ! web_url="$(tunnel_url "$web_log")"; then
  echo "Não foi possível obter a URL pública do web. Consulte: $web_log" >&2
  exit 1
fi

cat <<EOF

Túneis ativos — copie estes valores:

API_URL=$api_url
WEB_URL=$web_url
GITHUB_APP_CALLBACK_URL=$api_url/auth/github/callback
Webhook URL: $api_url/github/webhooks

Configure VITE_API_URL=/api antes de iniciar o Vite.
Abra somente WEB_URL no navegador. O Vite encaminhará /api para a API local,
mantendo os cookies de sessão no mesmo domínio do navegador.

Os túneis serão encerrados ao pressionar Ctrl+C.
EOF

wait "$api_pid" "$web_pid"
