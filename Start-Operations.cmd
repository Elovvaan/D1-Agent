@echo off
setlocal
cd /d "%~dp0"
if not exist "web\package.json" cd /d "D:\MyD1-Sports"
if not exist "web\package.json" goto failed
where node >nul 2>&1 || goto failed
set "URL=http://localhost:3000/operations"
call :check && goto ready
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {exit 1}" || goto failed
if not exist "node_modules\.bin\next.cmd" (
  call npm ci
  if errorlevel 1 goto failed
)
if not exist "web\.next\BUILD_ID" (
  call npm run build
  if errorlevel 1 goto failed
)
start "MyD1 Operations" cmd /k npm run start -w web -- -H 127.0.0.1 -p 3000
for /l %%i in (1,1,45) do (
  call :check && goto ready
  timeout /t 1 /nobreak >nul
)
:failed
echo Check the repository location, Node.js, port 3000 and server output.
pause
exit /b 1
:ready
start "" "%URL%"
exit /b 0
:check
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri $env:URL; if ($r.Content -match 'MyD1') {exit 0} } catch {} exit 1"
exit /b %errorlevel%
