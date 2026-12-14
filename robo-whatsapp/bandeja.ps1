# Robô de prospecção na bandeja do Windows (ícone ao lado do relógio).
# Liga o robô escondido, mostra o estado no ícone e avisa quando precisa de atenção.

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$pasta = $PSScriptRoot
$node = Join-Path $env:APPDATA 'nvm\v24.14.0\node.exe'
$registro = Join-Path $pasta 'robo.log'
$erros = Join-Path $pasta 'robo-erros.log'
$endereco = 'http://127.0.0.1:3210'

function Abrir-Conversas {
  $chrome = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) |
    Where-Object { $_ } |
    ForEach-Object { Join-Path $_ 'Google\Chrome\Application\chrome.exe' } |
    Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($chrome) { Start-Process $chrome -ArgumentList "--app=$endereco", '--window-size=1200,820' }
  else { Start-Process $endereco }
}

function Ler-Estado {
  try { return Invoke-RestMethod -Uri "$endereco/api/estado" -TimeoutSec 3 } catch { return $null }
}

# Robô já ligado: só abre a janela
if (Ler-Estado) { Abrir-Conversas; exit }

if (-not (Test-Path $node)) {
  [System.Windows.Forms.MessageBox]::Show("Não achei o Node 24 em $node.`nInstale com: nvm install 24.14.0", 'Robô de prospecção') | Out-Null
  exit 1
}

$script:robo = $null
function Ligar-Robo {
  $script:robo = Start-Process -FilePath $node -ArgumentList '--env-file=.env', 'src\index.js' -WorkingDirectory $pasta `
    -WindowStyle Hidden -RedirectStandardOutput $registro -RedirectStandardError $erros -PassThru
}
Ligar-Robo

$icone = New-Object System.Windows.Forms.NotifyIcon
$arquivoIcone = Join-Path $pasta '..\public\favicon.ico'
$icone.Icon = if (Test-Path $arquivoIcone) { New-Object System.Drawing.Icon $arquivoIcone } else { [System.Drawing.SystemIcons]::Application }
$icone.Text = 'Robô de prospecção: ligando…'
$icone.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemAbrir = $menu.Items.Add('Abrir conversas')
$itemAbrir.Font = New-Object System.Drawing.Font($itemAbrir.Font, [System.Drawing.FontStyle]::Bold)
$itemAbrir.add_Click({ Abrir-Conversas })
$menu.Items.Add('Ver registro').add_Click({ Start-Process notepad.exe $registro }) | Out-Null
$itemReligar = $menu.Items.Add('Religar robô')
$itemReligar.Visible = $false
$itemReligar.add_Click({ $itemReligar.Visible = $false; Ligar-Robo })
$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null
$menu.Items.Add('Desligar robô').add_Click({
  if ($script:robo -and -not $script:robo.HasExited) { Stop-Process -Id $script:robo.Id -Force }
  $icone.Visible = $false
  $icone.Dispose()
  [System.Windows.Forms.Application]::Exit()
}) | Out-Null
$icone.ContextMenuStrip = $menu
$icone.add_DoubleClick({ Abrir-Conversas })

function Avisar($titulo, $texto, $tipo = 'Info') {
  $icone.ShowBalloonTip(8000, $titulo, $texto, [System.Windows.Forms.ToolTipIcon]::$tipo)
}

# Confere o robô a cada 10 segundos e avisa nas mudanças
$script:ultimo = 'ligando'
$relogio = New-Object System.Windows.Forms.Timer
$relogio.Interval = 10000
$relogio.add_Tick({
  if ($script:robo.HasExited) {
    $agora = 'parado'
    $icone.Text = 'Robô de prospecção: PARADO'
    $itemReligar.Visible = $true
  } else {
    $e = Ler-Estado
    if (-not $e) { $agora = 'ligando'; $icone.Text = 'Robô de prospecção: ligando…' }
    elseif ($e.conectado) { $agora = 'conectado'; $icone.Text = "Robô de prospecção: conectado (modo $($e.modo))" }
    elseif ($e.qr) { $agora = 'qr'; $icone.Text = 'Robô de prospecção: leia o QR code' }
    else { $agora = 'desconectado'; $icone.Text = 'Robô de prospecção: reconectando…' }
  }
  if ($agora -ne $script:ultimo) {
    switch ($agora) {
      'conectado' { Avisar 'Robô de prospecção' 'Conectado ao WhatsApp e trabalhando.' }
      'qr' { Avisar 'Robô de prospecção' 'Conecte o WhatsApp: leia o QR code na janela de conversas.' 'Warning' }
      'desconectado' { Avisar 'Robô de prospecção' 'O WhatsApp desconectou. Tentando reconectar…' 'Warning' }
      'parado' { Avisar 'Robô de prospecção' 'O robô parou. Clique com o botão direito no ícone para ver o registro ou religar.' 'Error' }
    }
    $script:ultimo = $agora
  }
})
$relogio.Start()

[System.Windows.Forms.Application]::Run()
