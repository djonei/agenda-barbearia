@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Robo de prospeccao.lnk'); $s.TargetPath = '%~dp03-iniciar-robo.cmd'; $s.WorkingDirectory = '%~dp0'; $s.WindowStyle = 7; $s.IconLocation = '%~dp0..\public\favicon.ico'; $s.Description = 'Liga o robo e abre as conversas de prospeccao'; $s.Save()"
if errorlevel 1 (echo Nao consegui criar o atalho. & pause & exit /b 1)
echo Atalho "Robo de prospeccao" criado na area de trabalho.
pause
