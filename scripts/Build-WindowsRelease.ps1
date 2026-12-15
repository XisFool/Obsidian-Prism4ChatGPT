param(
    [Parameter(Mandatory)] [string]$Destination,
    [Parameter(Mandatory)] [string]$Staging,
    [string]$Dotnet = 'dotnet',
    [string]$MakeNsis = 'makensis',
    [string]$NodeArchive
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$project = Join-Path $repo 'windows/Prism.Windows.csproj'
$preview = ([xml](Get-Content -LiteralPath $project -Raw)).Project.PropertyGroup.Version
$version = $preview.Split('-')[0]
$dotnetExe = (Get-Command $Dotnet -ErrorAction Stop).Source
$nsisExe = (Get-Command $MakeNsis -ErrorAction Stop).Source
$destinationPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
$stagingPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Staging)
$payload = Join-Path $stagingPath 'payload'
$output = Join-Path $destinationPath "Prism-for-ChatGPT-$preview-win-x64.exe"
if (Test-Path -LiteralPath $stagingPath) { throw 'Staging must be a new directory.' }
if (Test-Path -LiteralPath $output) { throw 'Choose an output directory without an existing build of this preview.' }
New-Item -ItemType Directory -Path $destinationPath, $payload | Out-Null

$nodeVersion = '24.23.0'
$nodeName = "node-v$nodeVersion-win-x64"
$archive = $NodeArchive
if (!$archive) {
    $archive = Join-Path $stagingPath "$nodeName.zip"
    & curl.exe -fLsS --retry 2 --max-time 600 "https://nodejs.org/dist/v$nodeVersion/$nodeName.zip" -o $archive
    if ($LASTEXITCODE) { throw "Node archive download failed with exit code $LASTEXITCODE" }
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne '7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772') {
    throw 'The Node archive does not match the pinned SHA-256.'
}
$nodeRoot = Join-Path $stagingPath 'node'
[IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path -LiteralPath $archive).Path, $nodeRoot)
$node = Join-Path $nodeRoot "$nodeName/node.exe"
if ((Get-FileHash -LiteralPath $node -Algorithm SHA256).Hash -ne '1a86b01b32f129527aaf4226c334a8f75a0d318fd021c9f05112f3b8bac08c25') {
    throw 'The bundled Node executable does not match the pinned SHA-256.'
}

$plugin = Join-Path $repo 'plugins/prism'
$bundler = Join-Path $plugin 'node_modules/esbuild'
if (!(Test-Path -LiteralPath (Join-Path $bundler 'lib/main.js'))) {
    & npm ci --prefix $plugin --cache (Join-Path $stagingPath 'npm-cache') --no-audit --no-fund
    if ($LASTEXITCODE) { throw "npm ci failed with exit code $LASTEXITCODE" }
}

$marketplace = Join-Path $payload 'marketplace'
$marketPlugin = Join-Path $marketplace 'plugins/prism'
$marketRuntime = Join-Path $marketPlugin 'runtime'
New-Item -ItemType Directory -Path (Join-Path $marketplace '.agents/plugins'), (Join-Path $marketPlugin '.codex-plugin'), $marketRuntime | Out-Null
$market = Get-Content -LiteralPath (Join-Path $repo '.agents/plugins/marketplace.json') -Raw | ConvertFrom-Json -AsHashtable
$market.name = 'prism-windows-preview'
$market.interface.displayName = 'Prism Local Preview'
$market | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $marketplace '.agents/plugins/marketplace.json') -Encoding utf8NoBOM
Copy-Item -LiteralPath (Join-Path $repo 'windows/mcp.json') -Destination $marketPlugin
Copy-Item -LiteralPath $node, (Join-Path $nodeRoot "$nodeName/LICENSE") -Destination $marketRuntime
foreach ($manifest in 'plugin.json', '.codex-plugin/plugin.json') {
    $json = Get-Content -LiteralPath (Join-Path $plugin $manifest) -Raw | ConvertFrom-Json -AsHashtable
    $json.version = $preview
    $json.description = 'Open Prism Tavern to choose input-card companions and customize the chat background, glow, and ripples.'
    if ($json.Contains('interface')) {
        $json.interface.displayName = 'Prism Tavern Preview'
        $json.interface.shortDescription = 'Choose companions and customize chat background, glow, and ripples.'
        $json.interface.longDescription = $json.description
    }
    $json | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $marketPlugin $manifest) -Encoding utf8NoBOM
}

Push-Location -LiteralPath $plugin
try {
    & $node 'build.mjs' '--windows' (Join-Path $marketPlugin 'dist')
    if ($LASTEXITCODE) { throw "Prism Tavern build failed with exit code $LASTEXITCODE" }
}
finally { Pop-Location }

$bundle = Join-Path $stagingPath 'renderer.js'
& $node -e 'const [tool,input,output]=process.argv.slice(1);require(tool).buildSync({entryPoints:[input],outfile:output,loader:{".html":"text",".css":"text"},bundle:true,format:"iife",globalName:"PrismWindowsBundle",target:"chrome130",legalComments:"inline",minify:true})' `
    $bundler (Join-Path $repo 'windows/renderer.mjs') $bundle
if ($LASTEXITCODE) { throw "Prism renderer build failed with exit code $LASTEXITCODE" }

$previousDotnetCliHome = $env:DOTNET_CLI_HOME
$previousAddGlobalToolsToPath = $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH
$previousGenerateAspNetCertificate = $env:DOTNET_GENERATE_ASPNET_CERTIFICATE
$previousTelemetryOptOut = $env:DOTNET_CLI_TELEMETRY_OPTOUT
try {
    $env:DOTNET_CLI_HOME = Join-Path $stagingPath 'dotnet-home'
    $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = 'false'
    $env:DOTNET_GENERATE_ASPNET_CERTIFICATE = 'false'
    $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
    & $dotnetExe publish $project -c Release -r win-x64 --self-contained true --artifacts-path (Join-Path $stagingPath 'build') `
        '-p:PublishSingleFile=true' '-p:IncludeNativeLibrariesForSelfExtract=true' '-p:EnableCompressionInSingleFile=true' `
        "-p:PrismWindowsBundle=$bundle" --output $payload
    if ($LASTEXITCODE) { throw "dotnet publish failed with exit code $LASTEXITCODE" }
}
finally {
    $env:DOTNET_CLI_HOME = $previousDotnetCliHome
    $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = $previousAddGlobalToolsToPath
    $env:DOTNET_GENERATE_ASPNET_CERTIFICATE = $previousGenerateAspNetCertificate
    $env:DOTNET_CLI_TELEMETRY_OPTOUT = $previousTelemetryOptOut
}

Copy-Item -LiteralPath (Join-Path $repo 'LICENSE') -Destination (Join-Path $payload 'LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $repo 'NOTICE'), (Join-Path $repo 'THIRD_PARTY_NOTICES.md') -Destination $payload
$dotnetRoot = Split-Path -Parent $dotnetExe
Copy-Item -LiteralPath (Join-Path $dotnetRoot 'LICENSE.txt') -Destination (Join-Path $payload 'dotnet-LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $dotnetRoot 'ThirdPartyNotices.txt') -Destination (Join-Path $payload 'dotnet-ThirdPartyNotices.txt')

$source = Join-Path $stagingPath 'source'
$files = @('LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md', '.agents/plugins/marketplace.json',
    'scripts/Build-WindowsRelease.ps1', 'shared/settings.cjs', 'shared/preference-path.cjs',
    'native/LocalHost.cs', 'native/CdpTransport.cs', 'native/TcpListenerOwner.cs', 'native/suite-pets.mjs',
    'plugins/prism/package.json', 'plugins/prism/package-lock.json', 'plugins/prism/build.mjs',
    'plugins/prism/plugin.json', 'plugins/prism/.codex-plugin/plugin.json')
foreach ($path in $files) {
    $target = Join-Path $source $path
    New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $repo $path) -Destination $target
}
foreach ($dir in 'windows', 'vendor/prism', 'plugins/prism/server', 'plugins/prism/ui', 'plugins/prism/test') {
    $target = Join-Path $source $dir
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    Get-ChildItem -File -LiteralPath (Join-Path $repo $dir) | Copy-Item -Destination $target
}
[IO.Compression.ZipFile]::CreateFromDirectory($source, (Join-Path $payload 'Prism-Windows-Source.zip'))

& $nsisExe '/WX' "/DVERSION=$version" "/DPREVIEW=$preview" "/DPAYLOAD=$payload" "/DOUTPUT=$output" (Join-Path $repo 'windows/installer.nsi')
if ($LASTEXITCODE) { throw "makensis failed with exit code $LASTEXITCODE" }
$checksum = Get-FileHash -LiteralPath $output -Algorithm SHA256
('{0}  {1}' -f $checksum.Hash.ToLowerInvariant(), (Split-Path -Leaf $output)) | Set-Content -Encoding ascii -LiteralPath "$output.sha256"
$checksum
