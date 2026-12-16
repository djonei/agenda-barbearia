"""Monta as fichas (prospects.demo_ficha) a partir da parte escrita + dados do Google e gera o SQL de gravação.

Uso: python -I ficha.py <pasta-de-trabalho>
Lê <pasta>/entrada.json e <pasta>/google/<place>.json; grava <pasta>/fichas.json e <pasta>/update.sql.

entrada.json = { "<prospect_id>": {
  "place": "<google_place_id>", "slug": "lila-borgonha", "nome": "Studio Lila Borgonha",
  "core": "Lila Borgonha", "desc": "Studio · Manicure", "ramo": "manicure", "tema": "light",
  "cor": "#7b1f3a", "cor_destaque": "#a96d7f" (opcional; sem ela, clareia a cor), "capa": 1..3,
  "frase": "...", "pros": [["Lila", true]] (nome, é dono), "serv": [["Manicure", 35, 45], ...],
  "simbolo": "...", "referencia": "descrição da logo real (ou 'Sem logo: ...')",
  "instagram": "usuario" ou null, "fonte_instagram": "https://www.instagram.com/usuario/ (lido em dd/mm/aaaa)" ou null,
  "whatsapp": "47999998888" (opcional; sem ele, usa o celular do Google), "obs": "..." ou null,
  "fontes": {"tagline": "bio do Instagram", ...} (opcional; troca as fontes padrão) } }

Negócio fora do Google (place nulo ou "instagram:..."): informar também "endereco" ("Rua X, 20 - Bairro, Brusque"),
"bairro", "maps_url" (opcional) e "horarios" ({"0": [], "1": [["09:00", "19:00"]], ...}, 0 = domingo).
"""
import json
import os
import re
import sys
from datetime import datetime, timezone

sys.stdout.reconfigure(encoding='utf-8')

ROTULO = {
    'barbearia': ('Barbeiro', 'Barbeiros'),
    'salao': ('Profissional', 'Profissionais'),
    'manicure': ('Manicure', 'Manicures'),
    'estetica': ('Esteticista', 'Esteticistas'),
    'sobrancelha': ('Designer', 'Designers'),
}


def clarear(hexcor, t=0.35):
    n = int(hexcor[1:], 16)
    rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    return '#' + ''.join(f'{round(c + (255 - c) * t):02x}' for c in rgb)


def horarios(g):
    dias = {str(d): [] for d in range(7)}  # 0 = domingo
    for p in g.get('regularOpeningHours', {}).get('periods', []):
        a, f = p['open'], p.get('close')
        if not f:
            continue
        dias[str(a['day'])].append([f"{a['hour']:02d}:{a.get('minute', 0):02d}", f"{f['hour']:02d}:{f.get('minute', 0):02d}"])
    return {d: sorted(v) for d, v in dias.items()}


pasta = sys.argv[1]
entrada = json.load(open(os.path.join(pasta, 'entrada.json'), encoding='utf-8'))
agora = datetime.now(timezone.utc).isoformat(timespec='seconds')
fichas = {}
for pid, f in entrada.items():
    no_google = bool(f.get('place')) and not f['place'].startswith('instagram:')
    g = json.load(open(os.path.join(pasta, 'google', f['place'] + '.json'), encoding='utf-8')) if no_google else {}
    bairro = f.get('bairro') or next(
        (c['longText'] for c in g.get('addressComponents', []) if 'sublocality_level_1' in c.get('types', [])), None)
    tel = re.sub(r'\D', '', g.get('nationalPhoneNumber') or '')
    rot = ROTULO[f['ramo']]
    fontes = {
        'tagline': 'avaliações do Google', 'profissionais': 'nomes citados nas avaliações do Google',
        'horarios': 'Google', 'servicos': 'modelo do ramo ajustado às especialidades das avaliações; preços de exemplo',
        'whatsapp': 'Instagram' if f.get('whatsapp') else 'telefone do perfil do Google',
    }
    if f.get('fonte_instagram'):
        fontes['instagram'] = f['fonte_instagram']
    fontes.update(f.get('fontes') or {})
    fichas[pid] = {
        'slug': f['slug'], 'nome': f['nome'], 'brand_core': f['core'], 'brand_descriptor': f['desc'],
        'categoria': f['ramo'], 'staff_label': rot[0], 'staff_label_plural': rot[1],
        'tagline': f['frase'], 'tema': f['tema'], 'cor_primaria': f['cor'],
        'cor_destaque': f.get('cor_destaque') or clarear(f['cor']),
        'capa': f"/capas/{f['ramo']}-{f['capa']}.webp",
        'endereco': f.get('endereco') or g.get('formattedAddress'), 'bairro': bairro, 'cidade': 'Brusque',
        'whatsapp': f.get('whatsapp') or (tel if len(tel) == 11 else None),
        'instagram': f.get('instagram'), 'maps_url': f.get('maps_url') or g.get('googleMapsUri'),
        'profissionais': [{'nome': n, 'dono': bool(d)} for n, d in f['pros']],
        'servicos': [{'nome': n, 'preco': p, 'duracao': d} for n, p, d in f['serv']],
        'horarios': f.get('horarios') or horarios(g),
        'logo': {'simbolo': f['simbolo'], 'referencia': f['referencia']},
        'fontes': fontes,
        'observacao': f.get('obs') or None,
        'coletado_em': agora,
        'conferida_em': agora,
    }

json.dump(fichas, open(os.path.join(pasta, 'fichas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
corpo = json.dumps(fichas, ensure_ascii=False)
assert '$f$' not in corpo
sql = (
    'update public.prospects p set demo_ficha = j.value, ficha_pedida_em = null\n'
    f'from jsonb_each($f${corpo}$f$::jsonb) j\n'
    "where p.id = j.key::uuid and p.status = 'novo' and p.demo_slug is null\n"
    'returning p.name, j.value->>\'slug\' as slug;'
)
open(os.path.join(pasta, 'update.sql'), 'w', encoding='utf-8').write(sql)
print(len(fichas), 'fichas')
for pid, f in fichas.items():
    print(f['slug'], '|', f['bairro'], '|', ', '.join(p['nome'] for p in f['profissionais']) or '(sem nome)', '|',
          f['whatsapp'], '|', sum(len(v) > 0 for v in f['horarios'].values()), 'dias', '|', f['instagram'])
