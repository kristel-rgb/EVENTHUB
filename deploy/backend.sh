#!/usr/bin/env bash
# Actualiza el BACKEND en su servidor EC2 (eventhub-backend) con lo que hay en GitHub.
#
# Uso (conectado por SSH al servidor del backend):
#   bash ~/eventhub/deploy/backend.sh            # trae main y reinicia la API
#   bash ~/eventhub/deploy/backend.sh <commit>   # vuelve a una versión anterior (rollback)
#
# Qué hace:
#   1. Revisa que no haya cambios hechos a mano en el servidor.
#   2. Anota el commit actual (para poder volver atrás).
#   3. Trae los cambios de GitHub (solo avance rápido, nunca mezcla).
#   4. Instala dependencias exactas (npm ci) de cloud/ y backend/.
#   5. Avisa si .env.example tiene variables nuevas que falten en .env.
#   6. Reinicia la API con PM2 y espera a que /api/v1/health responda.
#
# Nunca corre "npm run seed": en producción borraría los datos reales.
#
# Todo va dentro de main() para que bash lea el script completo antes de empezar:
# así no falla si "git pull" cambia este mismo archivo mientras corre.

set -euo pipefail

main() {
  local repo="${EVENTHUB_DIR:-$HOME/eventhub}"
  local branch="${EVENTHUB_BRANCH:-main}"
  local app="eventhub-api"
  local health="http://localhost:4000/api/v1/health"
  local target="${1:-}"

  # Node y PM2 se instalaron con nvm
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
  echo "$previous" > "$HOME/.eventhub-backend-anterior"
  echo "    Versión actual: $previous (guardada en ~/.eventhub-backend-anterior)"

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

  echo "==> 3. Instalando dependencias (npm ci)"
  (cd cloud && npm ci --omit=dev --no-audit --no-fund)
  (cd backend && npm ci --omit=dev --no-audit --no-fund)

  echo "==> 4. Revisando variables de entorno nuevas"
  local missing
  missing="$(comm -23 \
    <(grep -oE '^[A-Z0-9_]+' backend/.env.example | sort -u) \
    <(grep -oE '^[A-Z0-9_]+' backend/.env | sort -u) || true)"
  if [ -n "$missing" ]; then
    echo "    AVISO: estas variables están en .env.example pero no en el .env del servidor:"
    echo "$missing" | sed 's/^/      - /'
    echo "    Si el cambio las necesita, agregalas con 'nano ~/eventhub/backend/.env' y corré este script otra vez."
  else
    echo "    .env tiene todas las variables de .env.example"
  fi

  echo "==> 5. Reiniciando la API"
  pm2 restart "$app" --update-env
  pm2 save >/dev/null

  echo "==> 6. Esperando a que la API responda"
  local i
  for i in $(seq 1 15); do
    if curl -fsS "$health" >/dev/null 2>&1; then
      echo "    OK: $health responde ($current)"
      echo
      echo "Listo. Si algo falla, volvé a la versión anterior con:"
      echo "  bash ~/eventhub/deploy/backend.sh $previous"
      return 0
    fi
    sleep 2
  done

  echo "ERROR: la API no respondió en 30 segundos. Últimas líneas del registro:"
  pm2 logs "$app" --lines 30 --nostream || true
  echo
  echo "Para volver a la versión anterior:  bash ~/eventhub/deploy/backend.sh $previous"
  exit 1
}

main "$@"
