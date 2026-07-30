param(
    [string]$ProjectRef
)

$ErrorActionPreference = "Stop"

function Invoke-Supabase {
    param([string[]]$Arguments, [string]$Label)
    & supabase @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Label falló con código $LASTEXITCODE"
    }
}

if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) {
    Write-Host "Supabase CLI no está instalado."
    Write-Host "Instalación oficial: https://supabase.com/docs/guides/local-development/cli/getting-started"
    Write-Host "En Windows puede instalarse con Scoop o descargar el binario oficial."
    exit 1
}

if ([string]::IsNullOrWhiteSpace($ProjectRef)) {
    $ProjectRef = Read-Host "Project ref de Supabase"
}
if ([string]::IsNullOrWhiteSpace($ProjectRef) -or $ProjectRef -notmatch '^[a-z0-9]{8,40}$') {
    throw "El project ref no tiene un formato válido"
}

& supabase projects list --output json *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Es necesario autenticar Supabase CLI. El token no se guardará en el repositorio."
    Invoke-Supabase -Arguments @("login") -Label "Inicio de sesión"
}

Invoke-Supabase -Arguments @("link", "--project-ref", $ProjectRef) -Label "Vinculación"

$includeSeed = (Read-Host "¿Aplicar también la semilla segura? [S/n]").Trim().ToLowerInvariant()
$arguments = @("db", "push", "--linked")
if ($includeSeed -notin @("n", "no")) {
    $arguments += "--include-seed"
}
Invoke-Supabase -Arguments $arguments -Label "Migraciones remotas"

Write-Host "Supabase quedó vinculado y las migraciones solicitadas se aplicaron."
Write-Host "No se guardaron tokens, contraseñas ni cadenas de conexión en el repositorio."
