param(
    [Parameter(Mandatory=$true)][string]$Java25
)
$ErrorActionPreference = 'Stop'
$javaPath = (Resolve-Path -LiteralPath $Java25).Path
if (-not (Test-Path -LiteralPath (Join-Path $javaPath 'bin/java.exe'))) { throw 'Informe a pasta de um JDK 25, não a pasta bin.' }
$maven = (Get-Command mvn.cmd -ErrorAction Stop).Source
$root = Join-Path (Split-Path -Parent $PSScriptRoot) 'tributos-local'
New-Item -ItemType Directory -Force -Path $root | Out-Null
$root = (Resolve-Path -LiteralPath $root).Path
$oldJava = $env:JAVA_HOME
try {
    $env:JAVA_HOME = $javaPath
    $version = & (Join-Path $javaPath 'bin/java.exe') --version | Out-String
    if ($version -notmatch '(?m)^(openjdk|java) 25([.]|\s)') { throw 'As versões fixadas das calculadoras exigem JDK 25.' }
    $projects = @(
        @{Repo='calculadora-rtc-regime-regular'; Commit='0d4b073da96db8d015e50736d1552bbc7623224e'; Hash='50A29E23A27539584AEC98B99D994FCF98DB9ACD4B316DEFBABC382AA32EAFA6'},
        @{Repo='calculadora-rtc-simples-nacional'; Commit='a926d5a76095ac0295a6612a9a54db7ffead2396'; Hash='55F6D40AE821FA7EB426818AFD9B95D7FF94739CC1BBDE9397DD16F02214658B'}
    )
    foreach ($project in $projects) {
        $archive = Join-Path $root ($project.Repo + '-' + $project.Commit + '.zip')
        if (-not (Test-Path -LiteralPath $archive)) {
            Invoke-WebRequest -Uri ('https://codeload.github.com/ReceitaFederal/' + $project.Repo + '/zip/' + $project.Commit) -OutFile $archive
        }
        if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $project.Hash) { throw "Arquivo diferente do pacote verificado: $archive. Não foi extraído." }
        $source = Join-Path $root ($project.Repo + '-' + $project.Commit)
        if (-not (Test-Path -LiteralPath $source)) { Expand-Archive -LiteralPath $archive -DestinationPath $root }
        if ($project.Repo -eq 'calculadora-rtc-regime-regular') {
            $regular = $source
            Push-Location -LiteralPath $source
            try {
                New-Item -ItemType Directory -Force -Path 'calculadora/db' | Out-Null
                & $maven flyway:migrate '-Dflyway.configFiles=flyway/flyway-pro.conf' --batch-mode
                if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar a base SQLite oficial.' }
            } finally { Pop-Location }
        } else {
            New-Item -ItemType Directory -Force -Path (Join-Path $source 'calculadora/db') | Out-Null
            Copy-Item -LiteralPath (Join-Path $regular 'calculadora/db/calculadora-pro.db') -Destination (Join-Path $source 'calculadora/db/calculadora-pro.db')
        }
        Push-Location -LiteralPath $source
        try {
            & $maven package '-Dmaven.test.skip=true' --batch-mode
            if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar $($project.Repo)." }
        } finally { Pop-Location }
    }
    Write-Host 'Preparação concluída. Inicie uma calculadora em cada terminal com Iniciar-Calculadora.ps1.'
} finally { $env:JAVA_HOME = $oldJava }
