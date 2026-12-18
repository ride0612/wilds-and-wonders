param([switch]$NoZip, [switch]$Models)
$ErrorActionPreference = 'Stop'
$chess = Split-Path -Parent $PSScriptRoot
$project = Split-Path -Parent $chess
$build = Join-Path $project '.build\chess'
$sdk = Join-Path $project '.build\webview2'
$release = Join-Path $project 'release'
$win = Join-Path $release 'Shuihu-Windows-x64'
$game = Join-Path $win 'game'
$exeName = '绝不认书-水浒卷.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath "$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll")) {
    New-Item -ItemType Directory -Force -Path $sdk | Out-Null
    $pkg = Join-Path $project '.build\webview2.zip'
    Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg' -OutFile $pkg
    Expand-Archive -LiteralPath $pkg -DestinationPath $sdk -Force
}
New-Item -ItemType Directory -Force -Path $build,"$game\lan\runtime" | Out-Null
& node "$chess\tools\package.cjs" --icon
if ($LASTEXITCODE -ne 0) { throw 'Single-file build failed.' }
$nodeExe = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$nodeVersion = (& $nodeExe -p 'process.version')
if ((& $nodeExe -p 'process.arch') -ne 'x64') { throw 'Please use the x64 Node.js distribution.' }
$nodeLicense = Join-Path $build "NODE-LICENSE-$nodeVersion.txt"
if (!(Test-Path -LiteralPath $nodeLicense)) {
    Invoke-WebRequest -Uri "https://raw.githubusercontent.com/nodejs/node/$nodeVersion/LICENSE" -OutFile $nodeLicense
}
Copy-Item -LiteralPath "$chess\index.html" -Destination $game -Force
# Package every stylesheet that the game actually loads.
$markup = [IO.File]::ReadAllText("$chess\index.html")
$styles = [regex]::Matches($markup, '<link rel="stylesheet" href="([a-zA-Z0-9_-]+\.css)">')
if ($styles.Count -eq 0) { throw 'Missing game stylesheets.' }
foreach ($style in $styles) {
    Copy-Item -LiteralPath (Join-Path $chess $style.Groups[1].Value) -Destination $game -Force
}
foreach ($d in @('src','vendor','art')) {
    Copy-Item -LiteralPath "$chess\$d" -Destination $game -Recurse -Force
}
Copy-Item -LiteralPath "$chess\lan\server.cjs","$chess\lan\table.cjs" -Destination "$game\lan" -Force
Copy-Item -LiteralPath $nodeExe -Destination "$game\lan\runtime\node.exe" -Force
Copy-Item -LiteralPath $nodeLicense -Destination "$game\lan\runtime\LICENSE.txt" -Force
$cmd = [IO.File]::ReadAllText("$chess\联机开房.cmd").Replace('pushd "%~dp0"', 'pushd "%~dp0game"')
if (!$cmd.Contains('pushd "%~dp0game"')) { throw 'Unexpected LAN launcher.' }
[IO.File]::WriteAllText("$win\联机开房.cmd",($cmd -replace "\r?\n","`r`n"),[Text.Encoding]::ASCII)
$libs = @("$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll","$sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$sdk\runtimes\win-x64\native\WebView2Loader.dll")
Copy-Item -LiteralPath $libs -Destination $win -Force
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$win\$exeName" "/win32icon:$build\Shuihu.ico" "/win32manifest:$chess\native\app.manifest" /reference:System.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "/reference:$win\Microsoft.Web.WebView2.Core.dll" "/reference:$win\Microsoft.Web.WebView2.WinForms.dll" "$chess\native\Program.cs"
if ($LASTEXITCODE -ne 0) { throw 'Windows build failed.' }
Copy-Item -LiteralPath "$chess\native\使用说明.txt","$project\THIRD-PARTY-NOTICES.txt" -Destination $win -Force
# Write one complete archive with a single open handle. A transient lock on a
# final download name must not turn an interrupted build into a valid release.
function New-ShuihuArchive {
    param(
        [string]$Root,
        [string[]]$InputPaths,
        [ValidateSet('Shuihu-Windows-x64.zip','Shuihu-Models.zip')][string]$Name
    )
    $temp = Join-Path $build ([Guid]::NewGuid().ToString('N') + '.zip')
    $target = Join-Path $release $Name
    $inventory = @{}
    $archive = [IO.Compression.ZipFile]::Open($temp, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($item in $InputPaths) {
            $entry = Get-Item -LiteralPath $item -ErrorAction Stop
            $files = if ($entry.PSIsContainer) {
                Get-ChildItem -LiteralPath $entry.FullName -Recurse -File -ErrorAction Stop
            } else { $entry }
            foreach ($file in $files) {
                $relative = [IO.Path]::GetRelativePath($Root, $file.FullName).Replace('\','/')
                if ($relative.StartsWith('../') -or [IO.Path]::IsPathRooted($relative) -or $inventory.ContainsKey($relative)) {
                    throw "Invalid archive path $relative"
                }
                $inventory[$relative] = $file.Length
                [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$relative,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
            }
        }
    } finally { $archive.Dispose() }
    $check = [IO.Compression.ZipFile]::OpenRead($temp)
    try {
        if (!$inventory.Count -or $check.Entries.Count -ne $inventory.Count) { throw "Incomplete $Name" }
        foreach ($item in $check.Entries) {
            if ($inventory[$item.FullName] -ne $item.Length) { throw "Wrong size in $Name for $($item.FullName)" }
        }
    } finally { $check.Dispose() }
    [IO.File]::Move($temp,$target,$true)
}
if (!$NoZip) {
    $files = @("$win\$exeName","$win\联机开房.cmd","$win\使用说明.txt","$win\THIRD-PARTY-NOTICES.txt",$game)
    foreach ($dll in $libs) { $files += Join-Path $win (Split-Path -Leaf $dll) }
    New-ShuihuArchive -Root $win -InputPaths $files -Name 'Shuihu-Windows-x64.zip'
}
if ($Models) {
    & node "$chess\tools\model-pack.cjs"
    if ($LASTEXITCODE -ne 0) { throw 'Model export failed.' }
    New-ShuihuArchive -Root "$build\model-pack" -InputPaths "$build\model-pack" -Name 'Shuihu-Models.zip'
}
Write-Host "Built $win\$exeName with Node $nodeVersion"
