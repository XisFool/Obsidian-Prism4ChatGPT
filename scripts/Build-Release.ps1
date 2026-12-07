param(
    [Parameter(Mandatory)] [string]$Destination,
    [string]$Dotnet = 'dotnet'
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$destinationPath = [IO.Path]::GetFullPath($Destination)
$version = (Get-Content -LiteralPath "$repo/plugins/prism/plugin.json" -Raw | ConvertFrom-Json).version
$dotnetExe = (Get-Command $Dotnet -ErrorAction Stop).Source

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE) { throw "$Command exited with code $LASTEXITCODE" }
}

Push-Location "$repo/plugins/prism"
try {
    Invoke-Checked npm @('ci', '--no-audit', '--no-fund')
    Invoke-Checked npm @('run', 'build')
    Invoke-Checked npm @('test')
} finally { Pop-Location }

$locatorProject = "$repo/companion/windows/PrismLocator.csproj"
$previousAddGlobalToolsToPath = $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH
$previousGenerateAspNetCertificate = $env:DOTNET_GENERATE_ASPNET_CERTIFICATE
$previousTelemetryOptOut = $env:DOTNET_CLI_TELEMETRY_OPTOUT
try {
    $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = 'false'
    $env:DOTNET_GENERATE_ASPNET_CERTIFICATE = 'false'
    $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
    Invoke-Checked $dotnetExe @('publish', $locatorProject, '-c', 'Release', '-r', 'win-x64', '--self-contained', 'true')
}
finally {
    $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = $previousAddGlobalToolsToPath
    $env:DOTNET_GENERATE_ASPNET_CERTIFICATE = $previousGenerateAspNetCertificate
    $env:DOTNET_CLI_TELEMETRY_OPTOUT = $previousTelemetryOptOut
}
$locator = "$repo/companion/windows/bin/Release/net10.0-windows/win-x64/publish"
$dotnetRoot = Split-Path -Parent $dotnetExe
$locatorNotices = Join-Path $locator 'licenses'
New-Item -ItemType Directory -Force -Path $locatorNotices | Out-Null
Copy-Item -LiteralPath "$dotnetRoot/LICENSE.txt", "$dotnetRoot/ThirdPartyNotices.txt" -Destination $locatorNotices -Force

Push-Location "$repo/companion/desktop"
try {
    Invoke-Checked npm @('ci', '--no-audit', '--no-fund')
    Invoke-Checked npm @('run', 'build')
    Invoke-Checked node @('--test', 'placement.test.cjs')
    $builder = @('--no-install', 'electron-builder', '--win', 'nsis', '--x64')
    if ($env:ELECTRON_OVERRIDE_DIST_PATH) {
        $builder += "--config.electronDist=$env:ELECTRON_OVERRIDE_DIST_PATH"
    }
    Invoke-Checked npx $builder
} finally { Pop-Location }

$market = "$destinationPath/marketplace"
$plugin = "$market/plugins/prism"
$manifestDirectory = "$market/.agents/plugins"
New-Item -ItemType Directory -Force -Path $manifestDirectory, "$plugin/.codex-plugin", "$plugin/dist" | Out-Null
Copy-Item -LiteralPath "$repo/.agents/plugins/marketplace.json" -Destination $manifestDirectory -Force
Copy-Item -LiteralPath "$repo/plugins/prism/plugin.json", "$repo/plugins/prism/mcp.json" -Destination $plugin -Force
Copy-Item -LiteralPath "$repo/LICENSE", "$repo/NOTICE", "$repo/THIRD_PARTY_NOTICES.md" -Destination $plugin -Force
Copy-Item -LiteralPath "$repo/plugins/prism/.codex-plugin/plugin.json" -Destination "$plugin/.codex-plugin" -Force
Copy-Item -LiteralPath "$repo/plugins/prism/dist/server.cjs", "$repo/plugins/prism/dist/tavern.html",
    "$repo/plugins/prism/dist/npm-notices.txt" -Destination "$plugin/dist" -Force
Copy-Item -LiteralPath "$repo/scripts/Open-Prism-Plugin.ps1" -Destination $destinationPath -Force
$installer = "Prism-ChatGPT-$version-win-x64.exe"
Copy-Item -LiteralPath "$repo/companion/desktop/dist/package/$installer" -Destination $destinationPath -Force
Invoke-Checked tar.exe @('-a', '-c', '-f', "$destinationPath/Prism-Plugin-$version.zip",
    '-C', $destinationPath, 'marketplace', 'Open-Prism-Plugin.ps1')
