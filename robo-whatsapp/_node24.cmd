@echo off
rem Usa o Node 24 do nvm sem trocar a versao padrao do computador.
set "NODE24=%APPDATA%\nvm\v24.14.0"
if not exist "%NODE24%\node.exe" (
  echo Nao achei o Node 24 em %NODE24%.
  echo Instale com: nvm install 24.14.0
  pause
  exit /b 1
)
set "PATH=%NODE24%;%PATH%"
