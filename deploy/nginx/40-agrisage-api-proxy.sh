#!/bin/sh
set -eu
target=/etc/nginx/agrisage/api-proxy.conf
if [ -n "${API_UPSTREAM:-}" ]; then
  envsubst '${API_UPSTREAM}' < /etc/nginx/agrisage/api-proxy.conf.template > "$target"
  echo "agrisage: /api is forwarded to ${API_UPSTREAM}"
else
  : > "$target"
  echo "agrisage: API_UPSTREAM is empty, /api is not forwarded"
fi
