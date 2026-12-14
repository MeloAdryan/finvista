param(
    [Parameter(Mandatory=$true)][ValidateSet('Regular','Simples')][string]$Regime,
    [Parameter(Mandatory=$true)][string]$Java25
)
$ErrorActionPreference = 'Stop'
$root = Join-Path (Split-Path -Parent $PSScriptRoot) 'tributos-local'
if ($Regime -eq 'Regular') {
    $source = Join-Path $root 'calculadora-rtc-regime-regular-0d4b073da96db8d015e50736d1552bbc7623224e'
    $jar = 'target/api-regime-geral.jar'; $port=8083; $metrics=9101
} else {
    $source = Join-Path $root 'calculadora-rtc-simples-nacional-a926d5a76095ac0295a6612a9a54db7ffead2396'
    $jar = 'target/api-simples-nacional.jar'; $port=8084; $metrics=9103
}
$java = Join-Path (Resolve-Path -LiteralPath $Java25).Path 'bin/java.exe'
if (-not (Test-Path -LiteralPath (Join-Path $source $jar))) { throw 'Execute Preparar-Calculadoras.ps1 antes de iniciar.' }
Push-Location -LiteralPath $source
try {
    & $java '-Xms128m' '-Xmx512m' '-Dspring.profiles.active=offline' -jar $jar "--server.port=$port" '--server.address=127.0.0.1' "--management.server.port=$metrics" '--management.server.address=127.0.0.1'
    if ($LASTEXITCODE -ne 0) { throw 'A calculadora foi encerrada com erro. Confira a saída deste terminal.' }
} finally { Pop-Location }
