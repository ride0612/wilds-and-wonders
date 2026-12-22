#Requires -Version 5.1
<#
.SYNOPSIS
Prepare, build and archive the Windows x64 edition of Shuihu.
.DESCRIPTION
-EngineRoot is the installation directory containing Engine, or Engine itself.
If omitted, use UE_ROOT, the Epic installer registry, or the standard install path.
-OutputDirectory is a NEW archive directory. The launcher will be Windows\Shuihu.exe.
-UsePrepared checks an existing pack instead of regenerating the assets.
-DryRun prints both scripts' plans without calling Node, Unreal or AutomationTool.
.EXAMPLE
.\Package.ps1 -EngineRoot $env:UE_ROOT -OutputDirectory .\dist\Shuihu -DryRun
#>
[CmdletBinding()]
param(
    [Alias('Engine','UnrealRoot')][string]$EngineRoot = $env:UE_ROOT,
    [Alias('Version')][ValidatePattern('^\d+\.\d+$')][string]$EngineVersion = '5.9',
    [Alias('OutDir','Output','ArchiveDirectory')][string]$OutputDirectory,
    [ValidateRange(1,256)][int]$MaxParallelActions = 6,
    [Alias('Node')][string]$NodeExe = 'node.exe',
    [Alias('NodeRuntime','RuntimeDir')][string]$RuntimeDirectory = $env:SHUIHU_NODE,
    [Alias('NodePath','Dependencies')][string[]]$NodeModules = @(),
    [Alias('Playwright')][string]$PlaywrightPath = $env:SHUIHU_PLAYWRIGHT,
    [Alias('Chrome')][string]$ChromePath = $env:SHUIHU_CHROME,
    [Alias('SkipPrepare')][switch]$UsePrepared,
    [switch]$DryRun
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$chess = Split-Path -Parent $project
$repo = Split-Path -Parent $chess
$uproject = Join-Path $project 'Shuihu.uproject'

function Get-ShuihuAbsolute([string]$Path) {
    $full = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    return [IO.Path]::GetFullPath($full).TrimEnd('\','/')
}

function Assert-ShuihuDestination([string]$Path) {
    if ([IO.Directory]::Exists($Path) -or [IO.File]::Exists($Path)) {
        throw "Output already exists. Choose a new directory to protect previous builds and user files: $Path"
    }
    foreach ($protected in @($chess, $EngineRoot, (Join-Path $repo '.git'), (Join-Path $repo 'unreal'))) {
        if ($Path -eq $protected -or $Path.StartsWith($protected+'\',[StringComparison]::OrdinalIgnoreCase)) {
            throw "Output cannot be inside source control, source or engine directories: $Path"
        }
    }
    # Do not let a junction redirect archive or staging writes into protected folders.
    for ($dir = [IO.DirectoryInfo]::new($Path); $null -ne $dir; $dir = $dir.Parent) {
        if ($dir.Exists -and ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Choose a path without linked directories: $($dir.FullName)"
        }
    }
}

function Invoke-ShuihuBatch([string]$ScriptPath, [string[]]$Arguments) {
    $display = $Arguments | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }
    Write-Host ('> "{0}" {1}' -f $ScriptPath, ($display -join ' '))
    if ($DryRun) { return }
    & $ScriptPath @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$ScriptPath failed with exit code $LASTEXITCODE." }
}

if (-not $EngineRoot) {
    $registration = "HKLM:\SOFTWARE\EpicGames\Unreal Engine\$EngineVersion"
    $EngineRoot = Get-ItemPropertyValue -LiteralPath $registration -Name InstalledDirectory -ErrorAction SilentlyContinue
    if (-not $EngineRoot) { $EngineRoot = Join-Path $env:ProgramFiles "Epic Games\UE_$EngineVersion" }
}
$EngineRoot = Get-ShuihuAbsolute $EngineRoot
$engine = $EngineRoot
if ([IO.Path]::GetFileName($engine) -ne 'Engine') { $engine = [IO.Path]::Combine($engine,'Engine') }
$batch = [IO.Path]::Combine($engine,'Build','BatchFiles')
$build = [IO.Path]::Combine($batch,'Build.bat')
$uat = [IO.Path]::Combine($batch,'RunUAT.bat')
$buildVersion = [IO.Path]::Combine($engine,'Build','Build.version')

$tag = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N').Substring(0,8)
$work = Join-Path $repo '.build\chess\ue5'
if (-not $OutputDirectory) { $OutputDirectory = Join-Path $work "Packages\Shuihu-$tag" }
$archive = Get-ShuihuAbsolute $OutputDirectory
# UAT can clean its staging directory. Isolate it from player saves and previous runs.
$stage = Get-ShuihuAbsolute (Join-Path $work "Staging\$tag")
foreach ($item in @($uproject,$engine,$archive,$stage)) {
    if ($item -match '[\r\n"%!&|<>^]') { throw "Unsupported batch metacharacter in path: $item" }
}
Assert-ShuihuDestination $archive
Assert-ShuihuDestination $stage
if (-not $DryRun) {
    foreach ($file in @($uproject,$build,$uat,$buildVersion)) {
        if (-not [IO.File]::Exists($file)) { throw "Missing project or engine file: $file" }
    }
    $versionInfo = Get-Content -LiteralPath $buildVersion -Raw -Encoding UTF8 | ConvertFrom-Json
    $installed = "$($versionInfo.MajorVersion).$($versionInfo.MinorVersion)"
    if ($installed -ne $EngineVersion) {
        throw "Engine $installed found under $EngineRoot. Expected $EngineVersion. Check -EngineRoot and -EngineVersion."
    }
}
Write-Host "Unreal Engine $EngineVersion at $engine"
Write-Host "Archive: $archive"
$prepare = @{
    NodeExe = $NodeExe
    RuntimeDirectory = $RuntimeDirectory
    NodeModules = $NodeModules
    PlaywrightPath = $PlaywrightPath
    ChromePath = $ChromePath
    CheckOnly = $UsePrepared
    DryRun = $DryRun
}
& (Join-Path $PSScriptRoot 'Prepare.ps1') @prepare

$common = @("-Project=$uproject",'-WaitMutex','-NoHotReloadFromIDE','-NoUBA','-NoUnity',
            "-MaxParallelActions=$MaxParallelActions")
Invoke-ShuihuBatch $build (@('ShuihuEditor','Win64','Development') + $common)
Invoke-ShuihuBatch $build (@('Shuihu','Win64','Shipping') + $common)
Assert-ShuihuDestination $archive
Assert-ShuihuDestination $stage
Invoke-ShuihuBatch $uat @('BuildCookRun',"-project=$uproject",'-nop4','-nocompileeditor','-skipbuild',
    '-installed','-platform=Win64','-clientconfig=Shipping','-cook','-map=/Game/Juyi/Liangshan',
    '-stage',"-stagingdirectory=$stage",'-pak','-iostore','-compressed','-nodebuginfo','-archive',
    "-archivedirectory=$archive",'-unattended','-utf8output')
if ($DryRun) { return }

$windows = Join-Path $archive 'Windows'
Copy-Item -LiteralPath (Join-Path $project 'Docs\Play-Shuihu.txt') -Destination (Join-Path $windows 'README.txt')
foreach ($file in @('Shuihu.exe','Shuihu\Binaries\Win64\Shuihu-Win64-Shipping.exe',
                   'Shuihu\Content\Paks\global.utoc','Shuihu\Content\Paks\global.ucas',
                   'Shuihu\Content\Paks\Shuihu-Windows.pak','Shuihu\Content\Paks\Shuihu-Windows.utoc',
                   'Shuihu\Content\Paks\Shuihu-Windows.ucas')) {
    $path = Join-Path $windows $file
    if (-not [IO.File]::Exists($path) -or ([IO.FileInfo]$path).Length -eq 0) {
        throw "Missing packaged file: $path"
    }
}
# Folio is staged as NonUFS. Compare actual loose files, including both licenses,
# to catch a launchable archive with missing music, rules, pictures or models.
$source = Join-Path $project 'Content\Folio'
$destination = Join-Path $windows 'Shuihu\Content\Folio'
$files = Get-ChildItem -LiteralPath $source -Recurse -File | Where-Object {
    $_.Extension -in @('.exe','.txt','.png','.ttf','.cast','.pcm','.js','.cjs')
}
foreach ($file in $files) {
    $copy = Join-Path $destination $file.FullName.Substring($source.Length+1)
    if (-not [IO.File]::Exists($copy) -or
        (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash -ne
        (Get-FileHash -LiteralPath $copy -Algorithm SHA256).Hash) {
        throw "Missing or changed runtime data: $copy"
    }
}
Write-Host "Verified $($files.Count) loose files. Launch $(Join-Path $windows 'Shuihu.exe')"
