@echo off
cd /d "%~dp0"
call _node24.cmd || exit /b 1
echo Instalando o robo...
call npm install --no-fund --no-audit || (pause & exit /b 1)
if exist .env goto fim
copy /y .env.example .env >nul
echo.
echo Abra https://supabase.com/dashboard/project/ofmfgrwtrpuoihajenia/settings/api-keys
echo Em "Secret keys", copie a chave "default" (botao de copiar ao lado dela).
echo.
set /p CHAVE=Cole a chave aqui e tecle Enter: 
powershell -NoProfile -Command "(Get-Content .env) -replace '^SUPABASE_SERVICE_KEY=.*', 'SUPABASE_SERVICE_KEY=%CHAVE%' | Set-Content .env"
:fim
echo.
echo Pronto. Proximo: 2-entrar-no-claude.cmd
pause
