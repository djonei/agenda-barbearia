"""Monta um vídeo de ajuda vertical (1080x1920): capturas 585x1040 + legendas + narração da Thalita (edge-tts).

roteiro = {
  'titulo': 'Título da seção do artigo',
  'abertura': 'captura do título',
  'passos': [
     {'fala': 'texto narrado', 'legenda': 'texto na tela',
      'quadros': [('captura.jpg', (x, y) ou None, segundos ou None)]},  # None = o resto do tempo da fala
  ],
  'final': 'captura do resultado' ou None,
}
"""
import asyncio, os, subprocess, tempfile
import edge_tts
from PIL import Image, ImageDraw, ImageFont, ImageFilter

# Pasta dos vídeos (fora do repositório): capturas/<nome>/*.jpg entram, ajuda-<nome>.mp4 sai
PASTA = os.environ.get('VIDEOS_AJUDA', 'C:/Users/DSch05/Videos/meunegocio-ajuda')
CAPTURAS = os.path.join(PASTA, 'capturas')
W, H = 1080, 1920
FUNDO = (27, 23, 18)
OURO = (201, 151, 58)
CLARO = (245, 239, 230)
CINZA = (160, 150, 138)
FONTE = 'C:/Windows/Fonts/segoeuib.ttf'
FONTE_LEVE = 'C:/Windows/Fonts/segoeui.ttf'
TELA_X, TELA_Y, ESCALA = 150, 470, 780 / 585
VOZ = 'pt-BR-ThalitaMultilingualNeural'


def quebrar(texto, fonte, largura, desenho):
    linhas, atual = [], ''
    for p in texto.split():
        teste = (atual + ' ' + p).strip()
        if desenho.textlength(teste, font=fonte) <= largura:
            atual = teste
        else:
            linhas.append(atual)
            atual = p
    linhas.append(atual)
    return linhas


def quadro(destino, captura, texto=None, cor=CLARO, tamanho=60, toque=None):
    img = Image.new('RGB', (W, H), FUNDO)
    d = ImageDraw.Draw(img)
    d.text((W / 2, 70), 'meunegocio.vip  ·  Ajuda', font=ImageFont.truetype(FONTE_LEVE, 34), fill=CINZA, anchor='mm')
    if texto:
        f = ImageFont.truetype(FONTE, tamanho)
        linhas = quebrar(texto, f, W - 140, d)
        while len(linhas) > 4 and tamanho > 44:
            tamanho -= 4
            f = ImageFont.truetype(FONTE, tamanho)
            linhas = quebrar(texto, f, W - 140, d)
        alto = tamanho * 1.25
        y0 = 270 - (len(linhas) - 1) * alto / 2
        for i, l in enumerate(linhas):
            d.text((W / 2, y0 + i * alto), l, font=f, fill=cor, anchor='mm')
    tela = Image.open(captura).convert('RGB')
    tela = tela.resize((780, round(tela.size[1] * 780 / tela.size[0])), Image.LANCZOS)
    tela = tela.filter(ImageFilter.UnsharpMask(radius=1.2, percent=90, threshold=2))
    mascara = Image.new('L', tela.size, 0)
    ImageDraw.Draw(mascara).rounded_rectangle((0, 0, tela.size[0] - 1, tela.size[1] - 1), radius=46, fill=255)
    d.rounded_rectangle((TELA_X - 8, TELA_Y - 8, TELA_X + tela.size[0] + 7, TELA_Y + tela.size[1] + 7), radius=54, fill=(60, 52, 42))
    img.paste(tela, (TELA_X, TELA_Y), mascara)
    if toque:
        x = TELA_X + toque[0] * ESCALA
        y = TELA_Y + toque[1] * ESCALA
        camada = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        c = ImageDraw.Draw(camada)
        c.ellipse((x - 62, y - 62, x + 62, y + 62), fill=OURO + (35,), outline=OURO + (255,), width=8)
        img = Image.alpha_composite(img.convert('RGBA'), camada).convert('RGB')
    img.save(destino)


def duracao(arq):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arq]).strip())


async def narrar(falas, prefixo):
    arquivos = []
    for i, t in enumerate(falas, 1):
        mp3, wav = f'{prefixo}-fala{i}.mp3', f'{prefixo}-fala{i}.wav'
        await edge_tts.Communicate(t, VOZ).save(mp3)
        subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', mp3, wav])
        arquivos.append(wav)
    return arquivos


def montar(nome, roteiro):
    caps = os.path.join(CAPTURAS, nome)
    os.chdir(tempfile.mkdtemp(prefix=f'video-{nome}-'))  # áudios e quadros intermediários
    passos = roteiro['passos']
    audios = asyncio.run(narrar([p['fala'] for p in passos], nome))
    pausa, intro, fim = 0.7, 2.4, 3.0
    tomadas = []
    quadro('q0.png', os.path.join(caps, roteiro['abertura']), roteiro['titulo'], OURO, 72)
    tomadas.append(('q0.png', intro))
    inicios, t = [], intro
    for i, (p, a) in enumerate(zip(passos, audios)):
        total = duracao(a) + pausa + (0.6 if i == len(passos) - 1 else 0)
        inicios.append(t)
        t += total
        fixos = sum(q[2] for q in p['quadros'] if q[2])
        for j, (cap, toque, seg) in enumerate(p['quadros']):
            arq = f'q{i + 1}{chr(97 + j)}.png'
            quadro(arq, os.path.join(caps, cap), p['legenda'], toque=toque)
            tomadas.append((arq, seg if seg else max(1.0, total - fixos)))
    if roteiro.get('final'):
        quadro('qf.png', os.path.join(caps, roteiro['final']))
        tomadas.append(('qf.png', fim))
    with open('lista.txt', 'w') as f:
        for arq, s in tomadas:
            f.write(f"file '{arq}'\nduration {s:.3f}\n")
        f.write(f"file '{tomadas[-1][0]}'\n")
    total = sum(s for _, s in tomadas)
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'lista.txt']
    for a in audios:
        cmd += ['-i', a]
    atrasos = ';'.join(f'[{i + 1}:a]aresample=48000,adelay={int(inicios[i] * 1000)}:all=1[a{i}]' for i in range(len(audios)))
    mix = ''.join(f'[a{i}]' for i in range(len(audios)))
    filtro = (f'[0:v]fps=30,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st={total - 0.5:.2f}:d=0.5[v];'
              f'{atrasos};{mix}amix=inputs={len(audios)}:normalize=0,apad,atrim=0:{total:.2f}[a]')
    saida = os.path.join(PASTA, f'ajuda-{nome}.mp4')
    cmd += ['-filter_complex', filtro, '-map', '[v]', '-map', '[a]', '-c:a', 'aac', '-b:a', '160k',
            '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-tune', 'stillimage', '-r', '30',
            '-t', f'{total:.2f}', '-movflags', '+faststart', saida]
    subprocess.check_call(cmd)
    print(saida, f'{total:.1f}s')
