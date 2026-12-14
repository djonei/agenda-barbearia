@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Robo de prospeccao.lnk'); $s.TargetPath = 'powershell.exe'; $s.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%~dp0bandeja.ps1\"'; $s.WorkingDirectory = '%~dp0'; $s.WindowStyle = 7; $s.IconLocation = '%~dp0..\public\favicon.ico'; $s.Description = 'Liga o robo de prospeccao (icone perto do relogio)'; $s.Save()"
if errorlevel 1 (echo Nao consegui criar o atalho. & pause & exit /b 1)
echo Atalho "Robo de prospeccao" criado na area de trabalho.
pause
