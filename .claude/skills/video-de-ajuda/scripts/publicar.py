"""Publica um vídeo de ajuda no Backblaze B2 (bucket público meunegocio-ajuda) e apaga versões antigas.

  python publicar.py <nome>            envia ajuda-<nome>.mp4 e a capa; imprime o valor de `arquivo` para o artigo
  python publicar.py apagar <arquivo>  apaga <arquivo>.mp4 e <arquivo>.jpg do bucket (vídeo trocado ou removido)
  python publicar.py listar            lista o que está no bucket

O nome no bucket leva a impressão do conteúdo (<nome>-<8 letras>.mp4): vídeo novo = endereço novo, então o
navegador nunca fica com o vídeo velho guardado. A chave (só deste bucket) fica em C:/Users/DSch05/backblaze-meunegocio.txt
(keyID=... / applicationKey=...): usar só aqui, nunca exibir nem commitar.
"""
import base64, hashlib, json, os, subprocess, sys, tempfile, urllib.parse, urllib.request

PASTA = os.environ.get('VIDEOS_AJUDA', 'C:/Users/DSch05/Videos/meunegocio-ajuda')
CHAVE = os.environ.get('BACKBLAZE_CHAVE', 'C:/Users/DSch05/backblaze-meunegocio.txt')
BUCKET_ID = '515de36a739d8c30a72e0a10'
BUCKET = 'meunegocio-ajuda'
# Mesmo endereço de src/lib/ajuda/videos.ts (VIDEOS_URL)
PUBLICO = 'https://f005.backblazeb2.com/file/meunegocio-ajuda'
CACHE = 'public, max-age=31536000, immutable'


def _chave():
    dados = dict(l.strip().split('=', 1) for l in open(CHAVE, encoding='utf-8') if '=' in l)
    return dados['keyID'], dados['applicationKey']


def _post(url, token, corpo):
    req = urllib.request.Request(url, json.dumps(corpo).encode(), {'Authorization': token})
    return json.load(urllib.request.urlopen(req))


def entrar():
    kid, key = _chave()
    basic = base64.b64encode(f'{kid}:{key}'.encode()).decode()
    req = urllib.request.Request('https://api.backblazeb2.com/b2api/v3/b2_authorize_account',
                                 headers={'Authorization': f'Basic {basic}'})
    d = json.load(urllib.request.urlopen(req))
    return d['apiInfo']['storageApi']['apiUrl'], d['authorizationToken']


def enviar(api, token, caminho, nome, tipo):
    up = _post(f'{api}/b2api/v3/b2_get_upload_url', token, {'bucketId': BUCKET_ID})
    corpo = open(caminho, 'rb').read()
    req = urllib.request.Request(up['uploadUrl'], corpo, {
        'Authorization': up['authorizationToken'],
        'X-Bz-File-Name': urllib.parse.quote(nome),
        'Content-Type': tipo,
        'X-Bz-Content-Sha1': hashlib.sha1(corpo).hexdigest(),
        'X-Bz-Info-b2-cache-control': urllib.parse.quote(CACHE, safe=''),
    })
    json.load(urllib.request.urlopen(req))
    # Confere que abre pelo endereço público
    urllib.request.urlopen(urllib.request.Request(f'{PUBLICO}/{nome}', method='HEAD'))


def publicar(nome):
    mp4 = os.path.join(PASTA, f'ajuda-{nome}.mp4')
    arquivo = f'{nome}-{hashlib.sha1(open(mp4, "rb").read()).hexdigest()[:8]}'
    with tempfile.TemporaryDirectory() as tmp:
        capa = os.path.join(tmp, 'capa.jpg')
        # Capa = a abertura do vídeo (título sobre a tela), em tamanho de celular
        subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-ss', '1.5', '-i', mp4, '-frames:v', '1',
                               '-vf', 'scale=540:-2', '-q:v', '4', capa])
        api, token = entrar()
        enviar(api, token, mp4, f'{arquivo}.mp4', 'video/mp4')
        enviar(api, token, capa, f'{arquivo}.jpg', 'image/jpeg')
    print(arquivo)


def versoes(api, token, prefixo=''):
    d = _post(f'{api}/b2api/v3/b2_list_file_versions', token,
              {'bucketId': BUCKET_ID, 'prefix': prefixo, 'maxFileCount': 1000})
    return d['files']


def apagar(arquivo):
    api, token = entrar()
    for f in versoes(api, token, arquivo + '.'):
        if f['fileName'] in (f'{arquivo}.mp4', f'{arquivo}.jpg'):
            _post(f'{api}/b2api/v3/b2_delete_file_version', token, {'fileName': f['fileName'], 'fileId': f['fileId']})
            print('apagado', f['fileName'])


def listar():
    api, token = entrar()
    for f in versoes(api, token):
        print(f['fileName'], f['contentLength'])


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == 'apagar':
        apagar(sys.argv[2])
    elif sys.argv[1:] == ['listar']:
        listar()
    elif len(sys.argv) == 2:
        publicar(sys.argv[1])
    else:
        print(__doc__)
