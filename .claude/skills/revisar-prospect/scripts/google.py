"""Busca no Google Places os dados de cada negócio e mostra um resumo para montar a ficha.

Uso: python -I google.py <pasta-de-trabalho> <place_id> [<place_id> ...]
Grava <pasta>/google/<place_id>.json. A chave fica só em C:\\Users\\DSch05\\google-places.txt (nunca exibir).
"""
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding='utf-8')

CHAVE = open(r'C:\Users\DSch05\google-places.txt', encoding='utf-8').read().strip()
CAMPOS = ','.join([
    'id', 'displayName', 'formattedAddress', 'addressComponents', 'nationalPhoneNumber', 'internationalPhoneNumber',
    'websiteUri', 'regularOpeningHours', 'reviews', 'editorialSummary', 'primaryTypeDisplayName', 'googleMapsUri',
    'rating', 'userRatingCount', 'businessStatus',
])

pasta, ids = sys.argv[1], sys.argv[2:]
os.makedirs(os.path.join(pasta, 'google'), exist_ok=True)
for pid in ids:
    req = urllib.request.Request(
        f'https://places.googleapis.com/v1/places/{pid}?languageCode=pt-BR',
        headers={'X-Goog-Api-Key': CHAVE, 'X-Goog-FieldMask': CAMPOS},
    )
    try:
        d = json.load(urllib.request.urlopen(req, timeout=30))
    except urllib.error.HTTPError as e:
        print(pid, 'ERRO', e.code, e.read().decode()[:200])
        continue
    json.dump(d, open(os.path.join(pasta, 'google', pid + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    bairro = next((c['longText'] for c in d.get('addressComponents', []) if 'sublocality' in c.get('types', [])), '')
    print('=====', pid, '|', d['displayName']['text'], '|', d.get('primaryTypeDisplayName', {}).get('text'), '|', bairro,
          '|', d.get('businessStatus'))
    print('tel:', d.get('nationalPhoneNumber'), '| site:', d.get('websiteUri'))
    print('resumo:', d.get('editorialSummary', {}).get('text'))
    print('horario:', ' / '.join(d.get('regularOpeningHours', {}).get('weekdayDescriptions', [])))
    for r in d.get('reviews', []):
        t = (r.get('text') or r.get('originalText') or {}).get('text', '').replace('\n', ' ')
        print(' *', r.get('rating'), t[:300])
