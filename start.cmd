@echo off
setlocal
cd /d "%~dp0"
docker info >nul 2>&1
if errorlevel 1 (
  docker desktop start --timeout 120
  if errorlevel 1 goto fail
)
if not exist .env (
  powershell.exe -NoProfile -Command "@('DB_PASSWORD=' + [guid]::NewGuid().ToString('N'); 'ADMIN_PASSWORD=' + [guid]::NewGuid().ToString('N'); 'DEMO_PASSWORD=' + [guid]::NewGuid().ToString('N'); 'LOAD_DEMO=yes'; 'APP_PORT=8081') | Set-Content -Encoding ASCII .env"
  if errorlevel 1 goto fail
)
docker compose up -d --build --wait --wait-timeout 120
if errorlevel 1 goto fail
echo Demo login: demo
findstr /B DEMO_PASSWORD= .env
for /f "tokens=*" %%i in ('docker compose port app 8080') do start "" http://%%i
pause
exit /b 0
:fail
echo Check Docker Desktop and try again.
pause
exit /b 1
