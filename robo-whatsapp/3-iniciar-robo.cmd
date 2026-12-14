@echo off
cd /d "%~dp0"
call _node24.cmd || exit /b 1
title Robo de prospeccao - meunegocio.vip
echo Robo de prospeccao. A janela de conversas abre sozinha.
echo Para desligar o robo: feche esta janela.
echo.
node --env-file=.env src\index.js
if errorlevel 1 pause
