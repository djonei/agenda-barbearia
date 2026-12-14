@echo off
cd /d "%~dp0"
call _node24.cmd || exit /b 1
echo Instalando o robo...
call npm install --no-fund --no-audit || (pause & exit /b 1)
if exist .env goto fim
echo.
echo Abra https://supabase.com/dashboard/project/ofmfgrwtrpuoihajenia/settings/api-keys
echo Em "Secret keys", copie a chave "default" (botao de copiar ao lado dela).
echo.
set /p CHAVE=Cole a chave aqui e tecle Enter: 
if "%CHAVE%"=="" (echo Nenhuma chave colada. Rode de novo. & pause & exit /b 1)
powershell -NoProfile -Command "Set-Content -Path .env -Encoding ascii -Value @('SUPABASE_SERVICE_KEY=%CHAVE%','MODO=teste','LIMITE_DIA=5','AVISAR_WHATSAPP=','CLAUDE_MODELO=sonnet')"
if not exist .env (echo Nao consegui criar o arquivo .env. & pause & exit /b 1)
echo Arquivo .env criado.
:fim
echo.
echo Pronto. Proximo: 2-entrar-no-claude.cmd
pause
