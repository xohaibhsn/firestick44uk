@echo off
cd /d "%~dp0\..\.."
set "NODE20=C:\Users\LENOVO\.local-tools\node-v20.20.2-win-x64\node.exe"
if exist "%NODE20%" (
  "%NODE20%" "%~dp0make-admin-hash.js"
) else (
  node "%~dp0make-admin-hash.js"
)
echo.
pause