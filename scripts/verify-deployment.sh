#!/usr/bin/env bash
set -Eeuo pipefail

backend_url="${1:?Uso: scripts/verify-deployment.sh URL_BACKEND [--test-registration]}"
backend_url="${backend_url%/}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

assert_no_secrets() {
  if grep -Eiq 'postgres(ql)?://|DATABASE_URL|GEMINI_API_KEY|JWT_(ACCESS|REFRESH)_SECRET|password_hash' <<<"$1"; then
    echo "Una respuesta pública parece exponer configuración sensible." >&2
    exit 1
  fi
}

http_body=""
http_code="$(curl --silent --show-error --output >(cat >"${TMPDIR:-/tmp}/mteam-health.$$") --write-out '%{http_code}' "$backend_url/health")"
http_body="$(<"${TMPDIR:-/tmp}/mteam-health.$$")"
rm -f -- "${TMPDIR:-/tmp}/mteam-health.$$"
[[ "$http_code" == "200" ]] || { echo "/health devolvió HTTP $http_code" >&2; exit 1; }
assert_no_secrets "$http_body"
echo "/health: HTTP 200"

http_code="$(curl --silent --show-error --output >(cat >"${TMPDIR:-/tmp}/mteam-protected.$$") --write-out '%{http_code}' "$backend_url/api/user/profile")"
http_body="$(<"${TMPDIR:-/tmp}/mteam-protected.$$")"
rm -f -- "${TMPDIR:-/tmp}/mteam-protected.$$"
[[ "$http_code" == "401" ]] || { echo "Endpoint protegido devolvió HTTP $http_code" >&2; exit 1; }
assert_no_secrets "$http_body"
echo "Endpoint protegido sin token: HTTP 401"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Definí DATABASE_URL sólo en esta sesión para verificar PostgreSQL; el script no la imprimirá." >&2
  exit 1
fi
(cd "$repo_root/backend" && npm run db:verify)

if [[ "${2:-}" == "--test-registration" ]]; then
  email="deployment-check-$(date +%s)@example.invalid"
  payload="{\"name\":\"Deployment Check\",\"email\":\"$email\",\"password\":\"DeploymentCheck2026!\",\"timezone\":\"America/Argentina/Buenos_Aires\",\"deviceName\":\"verify-deployment.sh\"}"
  http_code="$(curl --silent --show-error --output >(cat >"${TMPDIR:-/tmp}/mteam-register.$$") --write-out '%{http_code}' \
    --header 'content-type: application/json' --data "$payload" "$backend_url/api/auth/register")"
  http_body="$(<"${TMPDIR:-/tmp}/mteam-register.$$")"
  rm -f -- "${TMPDIR:-/tmp}/mteam-register.$$"
  [[ "$http_code" == "201" ]] || { echo "Registro opcional devolvió HTTP $http_code" >&2; exit 1; }
  assert_no_secrets "$http_body"
  echo "Registro opcional: HTTP 201 (se creó un usuario de prueba)"
fi

echo "Despliegue verificado sin mostrar secretos."
