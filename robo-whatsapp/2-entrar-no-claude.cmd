@echo off
cd /d "%~dp0"
call _node24.cmd || exit /b 1
rem Configuracao do Claude so do robo: nao mexe no login do VS Code nem do app.
set "CLAUDE_CONFIG_DIR=%~dp0.claude-robo"
set ANTHROPIC_API_KEY=
echo Vai abrir o Claude Code. Entre com a sua conta PESSOAL (a do plano), nao a da empresa.
echo Se o navegador abrir logado na conta da empresa, troque de conta antes de autorizar.
echo Depois de entrar, digite /exit para sair.
echo.
claude
echo.
echo Testando o Claude do robo...
node --env-file=.env src\cerebro.js
echo.
echo Se apareceu "Claude respondeu", esta pronto. Proximo: 3-iniciar-robo.cmd
pause
