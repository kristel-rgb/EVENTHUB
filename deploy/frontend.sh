#!/usr/bin/env bash
# Actualiza el FRONTEND (Nuxt) en su servidor EC2 (eventhub-frontend) con lo que hay en GitHub.
#
# Uso (conectado por SSH al servidor del frontend):
#   bash ~/eventhub/deploy/frontend.sh            # trae main, compila y reinicia el sitio
#   bash ~/eventhub/deploy/frontend.sh <commit>   # vuelve a una versión anterior (rollback)
#
# Qué hace:
#   1. Revisa que no haya cambios hechos a mano en el servidor.
#   2. Anota el commit actual (para poder volver atrás).
#   3. Trae los cambios de GitHub (solo avance rápido, nunca mezcla).
#   4. Instala dependencias (npm ci) y compila (npm run build). Tarda 1 a 3 minutos.
#   5. Reinicia el sitio con PM2 y espera a que responda en el puerto 3000.
#
# La dirección de la API (NUXT_PUBLIC_API_BASE) no está en el repo:
# vive en ~/eventhub-web.config.cjs, fuera de la carpeta del código.
#
# Todo va dentro de main() para que bash lea el script completo antes de empezar:
# así no falla si "git pull" cambia este mismo archivo mientras corre.

set -euo pipefail

main() {
  local repo="${EVENTHUB_DIR:-$HOME/eventhub}"
  local branch="${EVENTHUB_BRANCH:-main}"
  local app="eventhub-web"
  local config="$HOME/eventhub-web.config.cjs"
  local site="http://localhost:3000/"
  local target="${1:-}"

  export NVM_DIR="$HOME/.nvm"
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"

  cd "$repo"

  echo "==> 1. Revisando cambios locales"
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "ERROR: hay archivos modificados a mano en el servidor:"
    git status --short --untracked-files=no
    echo "El código solo se cambia en GitHub. Revisá con 'git diff' y descartá con 'git checkout -- <archivo>'."
    exit 1
  fi

  local previous
  previous="$(git rev-parse --short HEAD)"
  echo "$previous" > "$HOME/.eventhub-frontend-anterior"
  echo "    Versión actual: $previous (guardada en ~/.eventhub-frontend-anterior)"

  echo "==> 2. Trayendo cambios de GitHub"
  git fetch origin "$branch"
  if [ -n "$target" ]; then
    git checkout --detach "$target"
  else
    git checkout "$branch"
    git pull --ff-only origin "$branch"
  fi
  local current
  current="$(git rev-parse --short HEAD)"
  echo "    Versión nueva: $current"
  git --no-pager log --oneline "$previous..$current" 2>/dev/null | head -20 || true

  echo "==> 3. Instalando dependencias y compilando (1 a 3 minutos)"
  cd frontend
  npm ci --no-audit --no-fund
  npm run build

  echo "==> 4. Reiniciando el sitio"
  if pm2 describe "$app" >/dev/null 2>&1; then
    pm2 restart "$app" --update-env
  else
    pm2 start "$config"
  fi
  pm2 save >/dev/null

  echo "==> 5. Esperando a que el sitio responda"
  local i
  for i in $(seq 1 15); do
    if curl -fsS -o /dev/null "$site" 2>/dev/null; then
      echo "    OK: $site responde ($current)"
      echo
      echo "Listo. Si algo falla, volvé a la versión anterior con:"
      echo "  bash ~/eventhub/deploy/frontend.sh $previous"
      return 0
    fi
    sleep 2
  done

  echo "ERROR: el sitio no respondió en 30 segundos. Últimas líneas del registro:"
  pm2 logs "$app" --lines 30 --nostream || true
  echo
  echo "Para volver a la versión anterior:  bash ~/eventhub/deploy/frontend.sh $previous"
  exit 1
}

main "$@"
