param(
    [Parameter(Mandatory = $true)]
    [string]$OutputDirectory,
    [string]$ComposeFile = "docker-compose.production.yml",
    [string]$EnvFile = ".env.production"
)

$ErrorActionPreference = "Stop"
$resolvedRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$resolvedOutput = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Force -Path $resolvedOutput | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $resolvedOutput "kirinbang-$timestamp.dump"
$containerPath = "/tmp/kirinbang-$timestamp.dump"

Push-Location $resolvedRoot
try {
    docker compose --env-file $EnvFile -f $ComposeFile exec -T postgres pg_dump -U kirinbang -d kirinbang -Fc -f $containerPath
    docker compose --env-file $EnvFile -f $ComposeFile cp "postgres:$containerPath" $backupPath
    docker compose --env-file $EnvFile -f $ComposeFile exec -T postgres rm -f $containerPath
    if ((Get-Item $backupPath).Length -eq 0) { throw "Backup file is empty" }
    Write-Output $backupPath
} finally {
    Pop-Location
}
