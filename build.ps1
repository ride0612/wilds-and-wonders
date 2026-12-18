param([string]$OutputFolder='release\绝不认书-离线版')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$sdkPath = Join-Path $PSScriptRoot '.build\webview2'
if (!(Test-Path -LiteralPath "$sdkPath\lib\net462\Microsoft.Web.WebView2.WinForms.dll")) {
    $bundled = Join-Path $PSScriptRoot 'release\WildsAndWonders-v0.9'
    if (Test-Path -LiteralPath "$bundled\Microsoft.Web.WebView2.WinForms.dll") {
        New-Item -ItemType Directory -Force -Path "$sdkPath\lib\net462","$sdkPath\runtimes\win-x64\native" | Out-Null
        Copy-Item -LiteralPath "$bundled\Microsoft.Web.WebView2.Core.dll","$bundled\Microsoft.Web.WebView2.WinForms.dll" -Destination "$sdkPath\lib\net462" -Force
        Copy-Item -LiteralPath "$bundled\WebView2Loader.dll" -Destination "$sdkPath\runtimes\win-x64\native" -Force
    } else {
    New-Item -ItemType Directory -Force -Path '.build' | Out-Null
    Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg' -OutFile '.build\webview2.zip'
    Expand-Archive -LiteralPath '.build\webview2.zip' -DestinationPath $sdkPath -Force
    }
}
$outputPath = Join-Path $PSScriptRoot $OutputFolder
New-Item -ItemType Directory -Force -Path "$outputPath\game" | Out-Null
foreach ($retiredFile in @('gacha.js','gacha-data.js','gacha.css','account.js','account.css','defense.js','arena.js','skill-fx.js','character-models.js','battle-scenery.js','battle3d.js')) {
    $retiredPath = Join-Path "$outputPath\game" $retiredFile
    if (Test-Path -LiteralPath $retiredPath -PathType Leaf) { Remove-Item -LiteralPath $retiredPath -Force }
}
Copy-Item -LiteralPath 'index.html','migration.html','style.css','lobby.css','battle.css','portrait-ui.css','cinematics.css','protagonist.css','dimension.css','pgr-theme.css','autochess.css','campaign-expansion.js','music.js','localization.js','combat-text.js','story.js','game.js','characters.js','campaign.js','presentation.js','cinematics.js','protagonist.js','dimension-story.js','dimension.js','autochess-data.js','autochess-core.js','hero-models.js','autochess-render.js','autochess-ui.js','lobby.js' -Destination "$outputPath\game" -Force
Copy-Item -LiteralPath 'desktop\story-smoke.js' -Destination "$outputPath\game" -Force
# Include 水浒卷 in the original lobby. Standalone build with LAN hosting is in chess/tools.
$waterPath = Join-Path $outputPath 'game\chess'
New-Item -ItemType Directory -Force -Path $waterPath | Out-Null
Copy-Item -LiteralPath 'chess\index.html','chess\entry.css','chess\skin.css','chess\pages.css','chess\story.css','chess\room.css' -Destination $waterPath -Force
Copy-Item -LiteralPath 'chess\art','chess\src','chess\vendor' -Destination $waterPath -Recurse -Force
# 先清空输出里的旧素材目录，避免上次构建留下已删除的立绘与模型
$outputAssets = Join-Path "$outputPath\game" 'assets'
if (Test-Path -LiteralPath $outputAssets) { Remove-Item -LiteralPath $outputAssets -Recurse -Force }
if (Test-Path -LiteralPath 'assets') {
    Copy-Item -LiteralPath 'assets' -Destination "$outputPath\game" -Recurse -Force
}
Copy-Item -LiteralPath "$sdkPath\lib\net462\Microsoft.Web.WebView2.Core.dll","$sdkPath\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$sdkPath\runtimes\win-x64\native\WebView2Loader.dll" -Destination $outputPath -Force
$compilerPath = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compilerPath /nologo /target:winexe /platform:x64 /optimize+ "/out:$outputPath\WildsAndWonders.exe" /reference:System.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "/reference:$outputPath\Microsoft.Web.WebView2.Core.dll" "/reference:$outputPath\Microsoft.Web.WebView2.WinForms.dll" 'desktop\Program.cs'
if ($LASTEXITCODE -ne 0) { throw 'Windows build failed.' }
Copy-Item -LiteralPath "$outputPath\WildsAndWonders.exe" -Destination "$outputPath\绝不认书.exe" -Force
Copy-Item -LiteralPath 'desktop\使用说明.txt' -Destination $outputPath -Force
Copy-Item -LiteralPath 'THIRD-PARTY-NOTICES.txt' -Destination $outputPath -Force
Compress-Archive -Path "$outputPath\绝不认书.exe","$outputPath\*.dll","$outputPath\game","$outputPath\使用说明.txt","$outputPath\THIRD-PARTY-NOTICES.txt" -DestinationPath 'release\绝不认书-Windows-x64.zip' -Force
Write-Output "Built: $outputPath\绝不认书.exe"
