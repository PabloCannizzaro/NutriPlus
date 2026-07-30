param(
    [Parameter(Mandatory = $true)]
    [string]$BackendUrl,
    [switch]$TestRegistration
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$baseUrl = $BackendUrl.TrimEnd("/")

function Get-HttpResult {
    param([string]$Uri, [string]$Method = "GET", [string]$Body = "")
    try {
        $parameters = @{
            Uri = $Uri
            Method = $Method
            UseBasicParsing = $true
        }
        if ($Body) {
            $parameters.ContentType = "application/json"
            $parameters.Body = $Body
        }
        $response = Invoke-WebRequest @parameters
        return @{ Status = [int]$response.StatusCode; Content = [string]$response.Content }
    }
    catch {
        if (-not $_.Exception.Response) { throw }
        $response = $_.Exception.Response
        $stream = $response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        try {
            return @{ Status = [int]$response.StatusCode; Content = $reader.ReadToEnd() }
        }
        finally {
            $reader.Dispose()
            $stream.Dispose()
        }
    }
}

function Assert-NoSecrets {
    param([string]$Content)
    if ($Content -match '(?i)postgres(?:ql)?://|DATABASE_URL|OPENAI_API_KEY|JWT_(?:ACCESS|REFRESH)_SECRET|password_hash') {
        throw "Una respuesta pública parece exponer configuración sensible"
    }
}

$health = Get-HttpResult -Uri "$baseUrl/health"
if ($health.Status -ne 200) { throw "/health devolvió HTTP $($health.Status)" }
Assert-NoSecrets -Content $health.Content
Write-Host "/health: HTTP 200"

$protected = Get-HttpResult -Uri "$baseUrl/api/user/profile"
if ($protected.Status -ne 401) {
    throw "El endpoint protegido debía devolver 401 y devolvió $($protected.Status)"
}
Assert-NoSecrets -Content $protected.Content
Write-Host "Endpoint protegido sin token: HTTP 401"

if ([string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
    throw "Definí DATABASE_URL sólo en esta sesión para verificar PostgreSQL; el script no la imprimirá"
}
Push-Location (Join-Path $repoRoot "backend")
try {
    & npm run db:verify
    if ($LASTEXITCODE -ne 0) { throw "La verificación PostgreSQL falló" }
}
finally {
    Pop-Location
}

if ($TestRegistration) {
    $suffix = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $payload = @{
        name = "Deployment Check"
        email = "deployment-check-$suffix@example.invalid"
        password = "DeploymentCheck2026!"
        timezone = "America/Argentina/Buenos_Aires"
        deviceName = "verify-deployment.ps1"
    } | ConvertTo-Json
    $registration = Get-HttpResult -Uri "$baseUrl/api/auth/register" -Method "POST" -Body $payload
    if ($registration.Status -ne 201) {
        throw "El registro opcional devolvió HTTP $($registration.Status)"
    }
    Assert-NoSecrets -Content $registration.Content
    Write-Host "Registro opcional: HTTP 201 (se creó un usuario de prueba)"
}

Write-Host "Despliegue verificado sin mostrar secretos."
