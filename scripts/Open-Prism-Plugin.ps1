$ErrorActionPreference = 'Stop'
$catalog = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'marketplace')).Path
$package = Get-AppxPackage -Name OpenAI.Codex
$codex = if ($package) { Join-Path $package.InstallLocation 'app/resources/codex.exe' }
if (!$codex -or !(Test-Path -LiteralPath $codex -PathType Leaf)) {
    $codex = (Get-Command codex.exe -ErrorAction Stop).Source
}

& $codex plugin marketplace add $catalog
if ($LASTEXITCODE) { throw "Marketplace registration failed ($LASTEXITCODE)" }
$manifest = Join-Path $catalog '.agents/plugins/marketplace.json'
$details = 'codex://plugins/prism?marketplacePath=' + [Uri]::EscapeDataString($manifest)
Start-Process -FilePath $details -WindowStyle Normal
