param(
    [switch]$SkipLint
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function Invoke-Checked {
    param([scriptblock]$Command, [string]$Label)
    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "$Label falló con código $LASTEXITCODE"
    }
}

Push-Location (Join-Path $repoRoot "backend")
try {
    Invoke-Checked { npm run quality } "Calidad del backend"
}
finally {
    Pop-Location
}

Push-Location (Join-Path $repoRoot "android-app")
try {
    $tasks = @("--no-daemon", "testDebugUnitTest", "assembleDebug")
    if (-not $SkipLint) {
        $tasks += "lintDebug"
    }
    Invoke-Checked { & ".\gradlew.bat" @tasks } "Calidad de Android"
}
finally {
    Pop-Location
}

$apk = Join-Path $repoRoot "android-app\app\build\outputs\apk\debug\app-debug.apk"
if (-not (Test-Path -LiteralPath $apk)) {
    throw "No se generó $apk"
}
Get-FileHash -Algorithm SHA256 -LiteralPath $apk
