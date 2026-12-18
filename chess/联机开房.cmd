@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Water Margin - Private LAN room
pushd "%~dp0" || goto missing
if not exist "lan\server.cjs" goto missing
set "RUNTIME=lan\runtime\node.exe"
if exist "%RUNTIME%" goto serve
where node.exe >nul 2>nul || goto missing
set "RUNTIME=node.exe"
:serve
echo Water Margin - trusted private networks only.
echo Keep this window open while playing. Press Ctrl+C to stop.
chcp 65001 >nul
"%RUNTIME%" lan\server.cjs --lan --open --port 47637
if errorlevel 1 pause
popd
exit /b
:missing
echo Missing game files or Node.js. Extract the entire release folder first.
pause
exit /b 1
