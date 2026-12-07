param(
    [Parameter(Mandatory)] [string]$Destination,
    [Parameter(Mandatory)] [string]$Staging,
    [string]$Dotnet = 'dotnet',
    [string]$MakeNsis = 'makensis'
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$project = Join-Path $repo 'native/Prism.Native.csproj'
$version = ([xml](Get-Content -LiteralPath $project -Raw)).Project.PropertyGroup.Version
$dotnetExe = (Get-Command $Dotnet -ErrorAction Stop).Source
$nsisExe = (Get-Command $MakeNsis -ErrorAction Stop).Source
$destinationPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
$stagingPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Staging)
$payload = Join-Path $stagingPath 'payload'
$output = Join-Path $destinationPath "Prism-for-ChatGPT-$version-win-x64.exe"

if (Test-Path -LiteralPath $stagingPath) { throw 'Staging must be a new directory.' }
New-Item -ItemType Directory -Path $destinationPath, $payload -Force | Out-Null

$plugin = Join-Path $repo 'plugins/prism'
$esbuild = Join-Path $plugin 'node_modules/esbuild/lib/main.js'
if (-not (Test-Path -LiteralPath $esbuild)) {
    & npm ci --prefix $plugin --no-audit --no-fund
    if ($LASTEXITCODE) { throw "npm ci failed with exit code $LASTEXITCODE" }
}
$bundle = Join-Path $stagingPath 'suite.js'
$bundler = Join-Path $plugin 'node_modules/esbuild'
& node -e 'const [tool,input,output]=process.argv.slice(1);require(tool).buildSync({entryPoints:[input],outfile:output,bundle:true,format:"iife",globalName:"PrismSuiteBundle",target:"chrome130",legalComments:"inline",minify:true})' `
    $bundler (Join-Path $repo 'native/suite.mjs') $bundle
if ($LASTEXITCODE) { throw "Prism UI bundle failed with exit code $LASTEXITCODE" }

$previousAddGlobalToolsToPath = $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH
$previousGenerateAspNetCertificate = $env:DOTNET_GENERATE_ASPNET_CERTIFICATE
$previousTelemetryOptOut = $env:DOTNET_CLI_TELEMETRY_OPTOUT
try {
    $env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = 'false'
    $env:DOTNET_GENERATE_ASPNET_CERTIFICATE = 'false'
    $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
    & $dotnetExe publish $project -c Release -r win-x64 --self-contained true --artifacts-path (Join-Path $stagingPath 'build') `
        '-p:PublishSingleFile=true' '-p:IncludeNativeLibrariesForSelfExtract=true' '-p:EnableCompressionInSingleFile=true' `
        "-p:PrismSuiteBundle=$bundle" --output $payload
    if ($LASTEXITCODE) { throw "dotnet publish failed with exit code $LASTEXITCODE" }
}
finally {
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
$sourceNative = Join-Path $source 'native'
$sourceScripts = Join-Path $source 'scripts'
$sourceVendor = Join-Path $source 'vendor/prism'
$sourceShared = Join-Path $source 'shared'
$sourcePlugin = Join-Path $source 'plugins/prism'
New-Item -ItemType Directory -Path $sourceNative, $sourceScripts, $sourceVendor, $sourceShared, $sourcePlugin | Out-Null
Get-ChildItem -LiteralPath (Join-Path $repo 'native') -File | Copy-Item -Destination $sourceNative
Get-ChildItem -LiteralPath (Join-Path $repo 'vendor/prism') -File | Copy-Item -Destination $sourceVendor
Copy-Item -LiteralPath (Join-Path $repo 'shared/settings.cjs') -Destination $sourceShared
Copy-Item -LiteralPath (Join-Path $plugin 'package.json'), (Join-Path $plugin 'package-lock.json') -Destination $sourcePlugin
Copy-Item -LiteralPath $PSCommandPath -Destination $sourceScripts
Copy-Item -LiteralPath (Join-Path $repo 'LICENSE'), (Join-Path $repo 'NOTICE'), (Join-Path $repo 'THIRD_PARTY_NOTICES.md') -Destination $source
[IO.Compression.ZipFile]::CreateFromDirectory($source, (Join-Path $payload 'Prism-Native-Source.zip'))

& $nsisExe '/WX' "/DVERSION=$version" "/DPAYLOAD=$payload" "/DOUTPUT=$output" (Join-Path $repo 'native/installer.nsi')
if ($LASTEXITCODE) { throw "makensis failed with exit code $LASTEXITCODE" }
Get-FileHash -LiteralPath $output -Algorithm SHA256
