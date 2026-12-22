#Requires -Version 5.1
<#
.SYNOPSIS
Build the local Shuihu data pack. Downloads and installation are never attempted.
.DESCRIPTION
Use an installed Node with sharp and playwright available to require(). Supply
extra node_modules directories via -NodeModules or NODE_PATH. -RuntimeDirectory
selects the Windows x64 distribution to ship, including node.exe and LICENSE.txt.
-PlaywrightPath accepts a package directory or entry file. -ChromePath accepts
a Chrome executable. Without these overrides the installed Chrome channel is used.
-DryRun prints the plan without starting programs or writing project files.
-CheckOnly validates an existing data pack without running the exporters.
.EXAMPLE
.\Prepare.ps1 -RuntimeDirectory $env:SHUIHU_NODE -NodeModules $env:NODE_PATH
#>
[CmdletBinding()]
param(
    [Alias('Node')][string]$NodeExe = 'node.exe',
    [Alias('NodeRuntime','RuntimeDir')][string]$RuntimeDirectory = $env:SHUIHU_NODE,
    [Alias('NodePath','Dependencies')][string[]]$NodeModules = @(),
    [Alias('Playwright')][string]$PlaywrightPath = $env:SHUIHU_PLAYWRIGHT,
    [Alias('Chrome')][string]$ChromePath = $env:SHUIHU_CHROME,
    [switch]$CheckOnly,
    [switch]$DryRun
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$chess = Split-Path -Parent $project
$repo = Split-Path -Parent $chess
$folio = Join-Path $project 'Content\Folio'
$bundle = Join-Path $folio 'Runtime'
$rules = @('roster','rules','combat','league','story','campaign','tape','planning')

function Get-ShuihuPath([string]$Path) {
    return $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
}
function Assert-ShuihuFile([string]$Path) {
    if (-not [IO.File]::Exists($Path) -or ([IO.FileInfo]$Path).Length -eq 0) {
        throw "Missing or empty Shuihu input: $Path"
    }
}
function Assert-ShuihuCopy([string]$Original, [string]$Copy) {
    Assert-ShuihuFile $Copy
    if ((Get-FileHash -LiteralPath $Original -Algorithm SHA256).Hash -ne
        (Get-FileHash -LiteralPath $Copy -Algorithm SHA256).Hash) {
        throw "Generated file differs from its source: $Copy"
    }
}
function Invoke-ShuihuNode([string]$Executable, [string[]]$Arguments) {
    Write-Host ('> "{0}" {1}' -f $Executable, ($Arguments -join ' '))
    if ($DryRun) { return }
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Node exited with $LASTEXITCODE while running $($Arguments -join ' ')" }
}

# Resolve paths from the caller's directory before entering Tools.
$tool = Get-Command -Name $NodeExe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if ($tool) { $NodeExe = $tool.Source }
elseif (-not $DryRun) { throw "Node not found. Specify -NodeExe or add node.exe to PATH." }
$search = @()
foreach ($item in $NodeModules) {
    foreach ($dir in ($item -split [IO.Path]::PathSeparator)) {
        if (-not $dir) { continue }
        $full = Get-ShuihuPath $dir
        if (-not $DryRun -and -not [IO.Directory]::Exists($full)) { throw "Missing dependency directory: $full" }
        $search += $full
    }
}
if ($env:NODE_PATH) {
    foreach ($dir in ($env:NODE_PATH -split [IO.Path]::PathSeparator)) {
        if ($dir) { $search += Get-ShuihuPath $dir }
    }
}
if ($PlaywrightPath) {
    $PlaywrightPath = Get-ShuihuPath $PlaywrightPath
    if ([IO.File]::Exists([IO.Path]::Combine($PlaywrightPath,'playwright','package.json'))) {
        $PlaywrightPath = [IO.Path]::Combine($PlaywrightPath,'playwright')
    }
}
if ($ChromePath) { $ChromePath = Get-ShuihuPath $ChromePath }
if ($RuntimeDirectory) {
    $RuntimeDirectory = Get-ShuihuPath $RuntimeDirectory
    if ([IO.Path]::GetFileName($RuntimeDirectory) -eq 'node.exe') {
        $RuntimeDirectory = [IO.Path]::GetDirectoryName($RuntimeDirectory)
    }
} else {
    $choices = @()
    if ($tool) { $choices += Split-Path -Parent $NodeExe }
    $choices += Join-Path $repo 'release\Shuihu-Windows-x64\game\lan\runtime'
    foreach ($candidate in $choices) {
        if ([IO.File]::Exists((Join-Path $candidate 'node.exe')) -and
            [IO.File]::Exists((Join-Path $candidate 'LICENSE.txt'))) {
            $RuntimeDirectory = $candidate
            break
        }
    }
}
if ($CheckOnly) { $RuntimeDirectory = $bundle }
if (-not $RuntimeDirectory -and -not $DryRun) {
    throw 'Supply -RuntimeDirectory with a Windows x64 node.exe and its official LICENSE.txt.'
}
if ($DryRun) { Write-Host 'DRY RUN. No assets, programs or tests will be executed.' }
Write-Host "Tools: $PSScriptRoot"
Write-Host "Windows runtime: $RuntimeDirectory"
Write-Host "Node search path: $($search -join [IO.Path]::PathSeparator)"
if ($PlaywrightPath) { Write-Host "Playwright: $PlaywrightPath" }
if ($ChromePath) { Write-Host "Chrome: $ChromePath" }

if (-not $DryRun) {
    foreach ($file in @('court.uasset','night.uasset','fire.uasset','snow.uasset','dawn.uasset',
                         'brocade.uasset','studio.uasset',
                         'M_Brush.uasset','M_Ink.uasset','M_Scroll.uasset','M_Spark.uasset',
                         'M_Cast.uasset','Liangshan.umap')) {
        Assert-ShuihuFile (Join-Path $project "Content\Juyi\$file")
    }
    foreach ($file in @('Fonts\Shuihu.ttf','Fonts\OFL.txt','Rules\server.cjs')) {
        Assert-ShuihuFile (Join-Path $folio $file)
    }
    $manifest = Join-Path $project 'Art\turnarounds.json'
    Assert-ShuihuFile $manifest
    $book = Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
    $ids = @($book.PSObject.Properties.Name)
    if ($ids.Count -ne 24) { throw "Expected exactly 24 reviewed turnarounds, found $($ids.Count)." }
    Assert-ShuihuFile (Join-Path $project 'Tests\rules.test.cjs')
    Assert-ShuihuFile (Join-Path $project 'Tests\prepared.test.cjs')
    Assert-ShuihuFile (Join-Path $chess 'tests\league-balance.cjs')
    foreach ($rule in $rules) { Assert-ShuihuFile (Join-Path $chess "src\$rule.js") }
    if (-not $CheckOnly -and $ChromePath) { Assert-ShuihuFile $ChromePath }
    $runtimeExe = Join-Path $RuntimeDirectory 'node.exe'
    $license = Join-Path $RuntimeDirectory 'LICENSE.txt'
    Assert-ShuihuFile $runtimeExe
    Assert-ShuihuFile $license
    if ((Get-Content -LiteralPath $license -Raw) -notmatch 'Node\.js') {
        throw "The runtime license does not identify Node.js: $license"
    }
    if (-not $CheckOnly -and [IO.Path]::GetFullPath($RuntimeDirectory).TrimEnd('\') -eq $bundle) {
        throw 'Use an external Node distribution, not Content\Folio\Runtime, for -RuntimeDirectory.'
    }
    $platform = & $runtimeExe -p "process.platform+'-'+process.arch"
    if ($LASTEXITCODE -ne 0 -or $platform -ne 'win32-x64') { throw "Expected Windows x64 Node, found $platform." }
}

$previous = @{}
foreach ($key in @('NODE_PATH','SHUIHU_NODE','SHUIHU_PLAYWRIGHT','SHUIHU_CHROME')) {
    $previous[$key] = [Environment]::GetEnvironmentVariable($key,'Process')
}
Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not $DryRun) {
        $env:NODE_PATH = ($search | Select-Object -Unique) -join [IO.Path]::PathSeparator
        $env:SHUIHU_NODE = $RuntimeDirectory
        $env:SHUIHU_PLAYWRIGHT = $PlaywrightPath
        $env:SHUIHU_CHROME = $ChromePath
    }
    if (-not $CheckOnly) {
        Invoke-ShuihuNode $NodeExe @('-e',"require('sharp');require(process.env.SHUIHU_PLAYWRIGHT||'playwright')")
        Invoke-ShuihuNode $NodeExe @('..\..\tools\views.cjs')
        Invoke-ShuihuNode $NodeExe @('turnarounds.cjs','--all','--stage')
        Invoke-ShuihuNode $NodeExe @('stage-content.cjs')
        Invoke-ShuihuNode $NodeExe @('export-cast.cjs')
        Invoke-ShuihuNode $NodeExe @('export-cast.cjs','--detail')
        Invoke-ShuihuNode $NodeExe @('export-audio.cjs')
    }
    Invoke-ShuihuNode $NodeExe @('turnarounds.cjs','--all','--check-png')
    Invoke-ShuihuNode $NodeExe @('export-audio.cjs','--check')
    if (-not $DryRun) {
        if (-not $CheckOnly) {
            foreach ($file in @('node.exe','LICENSE.txt')) {
                Assert-ShuihuCopy (Join-Path $RuntimeDirectory $file) (Join-Path $bundle $file)
            }
        }
        foreach ($rule in $rules) {
            Assert-ShuihuCopy (Join-Path $chess "src\$rule.js") (Join-Path $folio "Rules\core\$rule.js")
        }
    }
    # Check both adult rig headers, the Chinese glyph subset and UI art before cooking.
    Invoke-ShuihuNode $NodeExe @('--test','..\Tests\prepared.test.cjs')
    # Exercise the actual redistributable runtime with isolated test saves.
    Invoke-ShuihuNode (Join-Path $bundle 'node.exe') @('--test','..\Tests\rules.test.cjs')
} finally {
    Pop-Location
    if (-not $DryRun) {
        foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key],'Process') }
    }
}
if (-not $DryRun) { Write-Host 'Verified 24 turnarounds, both rig sets, audio, fonts, maps, rules and licensed runtime.' }
