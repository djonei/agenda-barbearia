@echo off
cd /d "%~dp0"
call _node24.cmd || exit /b 1
title Robo de prospeccao - meunegocio.vip
echo Para parar o robo: feche esta janela ou tecle Ctrl+C.
echo.
node --env-file=.env src\index.js
pause
