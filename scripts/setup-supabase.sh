#!/usr/bin/env bash
set -Eeuo pipefail

if ! command -v supabase >/dev/null 2>&1; then
  echo "Supabase CLI no está instalado."
  echo "Instalación oficial: https://supabase.com/docs/guides/local-development/cli/getting-started"
  exit 1
fi

project_ref="${1:-}"
if [[ -z "$project_ref" ]]; then
  read -r -p "Project ref de Supabase: " project_ref
fi
if [[ ! "$project_ref" =~ ^[a-z0-9]{8,40}$ ]]; then
  echo "El project ref no tiene un formato válido." >&2
  exit 1
fi

if ! supabase projects list --output json >/dev/null 2>&1; then
  echo "Es necesario autenticar Supabase CLI. El token no se guardará en el repositorio."
  supabase login
fi

supabase link --project-ref "$project_ref"

read -r -p "¿Aplicar también la semilla segura? [S/n] " include_seed
case "${include_seed,,}" in
  n|no) supabase db push --linked ;;
  *) supabase db push --linked --include-seed ;;
esac

echo "Supabase quedó vinculado y las migraciones solicitadas se aplicaron."
echo "No se guardaron tokens, contraseñas ni cadenas de conexión en el repositorio."
