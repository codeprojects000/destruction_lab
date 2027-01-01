@echo off
setlocal
cd /d "%~dp0"
if not exist "index.html" (
  echo Najpierw rozpakuj caly plik ZIP, a potem uruchom URUCHOM.bat z rozpakowanego folderu.
  pause
  exit /b 1
)
set "PAGE=%~dp0index.html"
set "PAGE=%PAGE:\=/%"
set "PAGE=file:///%PAGE%"
set "B="
for %%P in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do if not defined B if exist "%%~P" set "B=%%~P"
if not defined B (
  start "" "index.html"
  exit /b 0
)
start "" "%B%" --app="%PAGE%" --start-maximized --user-data-dir="%LocalAppData%\DestructionLab" --no-first-run --no-default-browser-check --force_high_performance_gpu --autoplay-policy=no-user-gesture-required
exit /b 0
