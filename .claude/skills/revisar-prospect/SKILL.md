---
name: revisar-prospect
description: Atende a fila de fichas da Prospecção do meunegocio.vip — primeiro os negócios em que o Djonei clicou "Pedir ficha" (prospects.ficha_pedida_em), depois todos os que ainda não têm ficha (rotina diária, 50 por dia, dias úteis às 14h). Para cada um, coleta Google Places + Instagram (no Chrome do Djonei, só leitura), descarta quem já usa sistema de agendamento ou atende só por ordem de chegada e grava a ficha da demo pronta para o botão "Gerar demo". Use em /revisar-prospect, "revisa os prospects", "atende a fila da prospecção", "monta as fichas pedidas" ou com um nome ("/revisar-prospect Barbearia X") para um negócio específico.
---

# Revisar prospect

Todo negócio novo da Prospecção sem ficha fica em **Fichas em preparo** (`/prospeccao`). Esta skill monta as fichas:
primeiro as que o Djonei pediu (botão **Pedir ficha**, grava `prospects.ficha_pedida_em`), depois as demais.
Quando a ficha é gravada com `conferida_em`, o cartão vai para **Sua vez** com o selo **Pronto para demo** e o botão
**Gerar demo** (`admin_criar_demo` + logos + ícone, ver `src/lib/demo-prospect.ts`).

**Rotina diária (decisão do Djonei, 17/12/2026):** a tarefa agendada `fichas-da-prospeccao` roda esta skill nos dias
úteis às 14h, com até 50 negócios por execução, até a fila acabar. Sem pedir confirmação. Se o Instagram pedir login,
verificação ou CAPTCHA, parar na hora (sem tentar contornar) e deixar no resumo o que aconteceu e quantos ficaram.

Trabalhar sem pedir confirmação a cada negócio: o pedido do Djonei na tela já é a autorização. No fim, um resumo curto.

## Regras fixas

- **Instagram:** só ler. Nada de curtir, seguir, comentar, mandar mensagem ou abrir stories. Devagar: um perfil por
  vez, com pausa de alguns segundos entre as páginas. Nunca digitar senha; se o Instagram pedir login ou mostrar
  verificação/CAPTCHA, parar e pedir ao Djonei para resolver no Chrome dele (passo a passo curto).
- **Chave do Google Places:** só em `C:\Users\DSch05\google-places.txt`, usada pelo script. Nunca exibir nem copiar.
- **Não inventar dado do negócio.** Profissionais só com nome citado (avaliações ou Instagram); sem nome, lista vazia
  (a demo cria um profissional com o nome da marca). Serviços: modelo do ramo ajustado às especialidades vistas, com
  preços de exemplo (`fontes.servicos` diz isso). Frase (`tagline`): resumo fiel do que as avaliações elogiam.
- Banco: Supabase MCP `execute_sql` no projeto `ofmfgrwtrpuoihajenia` (na nuvem, a Management API do CLAUDE.md).
- Até 50 negócios por execução (decisão do Djonei, 17/12/2026). Se a fila tiver mais, atender os 50 primeiros e avisar quantos ficaram.

## Passo 1 — Ler a fila

```sql
select id, name, category, google_place_id, phone, address, website, website_kind, rating, reviews, notes
from public.prospects
where excluido_em is null and status = 'novo' and demo_slug is null
  and demo_ficha->>'conferida_em' is null and website_kind is distinct from 'concorrente'
order by ficha_pedida_em nulls last, whatsapp_conferido = 'nao_tem', coalesce(reviews, 0) * coalesce(rating, 0) desc
limit 50;
```

Quem o robô conferiu sem WhatsApp no telefone do Google (`whatsapp_conferido = 'nao_tem'`) vai para o fim da fila, mas
não sai: o Instagram pode trazer um WhatsApp. Gravar o da bio em `whatsapp` faz o robô conferir de novo (trigger).
Sem telefone nenhum (`sem_numero`) também entra, pelo mesmo motivo.

Com um nome no pedido da skill, buscar esse negócio (`name ilike '%...%'` ou telefone só com dígitos), mesmo sem
pedido na fila. Fila vazia: dizer isso em uma linha e parar.

Pasta de trabalho: `<scratchpad>/revisar-prospect/<data-hora>/`.

## Passo 2 — Google

```bash
python -I .claude/skills/revisar-prospect/scripts/google.py "<pasta>" <place_id> <place_id> ...
```

Mostra, por negócio: tipo, bairro, `businessStatus`, telefone, site, horários e as avaliações. Olhar:
- `businessStatus` diferente de `OPERATIONAL` → sai (ver Passo 4).
- Site do Google: se for de sistema de agendamento → concorrente.
- Avaliações: nomes de profissionais, especialidades, se atende **só por ordem de chegada** ("não agenda", "chega e
  espera", "sem horário marcado"), se já cita sistema/app de agendamento.

**Fora do Google** (`google_place_id` começa com `instagram:`; o prospect veio do Instagram): pular este passo.
Endereço e bairro vêm do prospect (`address`) ou do Instagram; frase e serviços, da bio e dos destaques.
Horários: os da bio, se houver; senão, de exemplo (manicure/estética/sobrancelha: seg–sex 08:00–19:00, sáb
08:00–13:00; barbearia: ter–sex 09:00–19:00, sáb 08:00–14:00), com `fontes.horarios` = "exemplo (...)" e citado em `obs`.
No `entrada.json`, informar `endereco`, `bairro`, `horarios` e `fontes` (ver o topo de `scripts/ficha.py`).

## Passo 3 — Instagram (Chrome do Djonei)

Usar o Claude in Chrome (carregar as ferramentas numa só chamada do ToolSearch), numa aba nova.

1. Achar o perfil: o `websiteUri` do Google, se for instagram.com; senão buscar no Google
   `instagram "<nome>" Brusque` e pegar o link instagram.com que bate com o negócio (nome, cidade, fotos).
   Conferir que é o negócio e não um curso, um homônimo ou outra cidade. Não achou: `instagram` nulo e seguir.
2. No perfil, ler: foto do perfil (é a logo?), bio, link da bio e o visual do feed.
3. **Link da bio** (Linktree, site, link de WhatsApp): abrir e ver se leva a sistema de agendamento.
4. Anotar:
   - **Logo real** (`referencia`): descrição objetiva em português — formato, texto escrito, tipo de letra, cores,
     símbolo. Sem logo: `"Sem logo: <o que a foto do perfil mostra>; <tons do feed>."`
   - **Cores:** `cor` = a cor principal da marca; `cor_destaque` = a segunda cor, se houver. `tema`: `dark` se a marca
     é escura (fundo preto/grafite), senão `light`. A logo real manda: se ela tem letras brancas ou claras (sobre um
     círculo ou fundo escuro, ou solta), `tema` = `dark`, mesmo com o feed claro; assim a logo da demo fica igual à do
     Instagram e o nome não some no site (decisão do Djonei, 17/12/2026, caso Neila Seubert). Letras escuras → `light`.
   - **Símbolo** (`simbolo`): o elemento da logo real, ou um simples do ramo se não houver logo.
   - **WhatsApp** da bio, se for diferente do Google: usar o do Instagram em `whatsapp` e citar o outro em `obs`.
5. Fechar a aba no fim.

## Passo 4 — Quem sai

Sistemas de agendamento (lista não exaustiva): App Barber, CashBarber, Trinks, Booksy, Avec, Simples Agenda,
Agendor, BeautyDate, Salão99, Gendo, Fresha, AgendaPro, Belasis, Calendly, link de agendamento próprio.

- **Concorrente** (já usa sistema): `website_kind = 'concorrente'`, sem ficha, nota com a prova, e sai da prospecção
  (vai para Encerrados → Excluídos; decisão do Djonei, 17/12/2026, para não ficar perdido só em Todos).
  ```sql
  update public.prospects set website_kind = 'concorrente', excluido_em = now(), ficha_pedida_em = null, demo_ficha = null,
    notes = concat_ws(E'\n', notes, 'Revisão <dd/mm>: usa <sistema> (<onde viu>).') where id = '<id>';
  ```
- **Só ordem de chegada** ou **fechado**: sai da prospecção.
  ```sql
  update public.prospects set excluido_em = now(), ficha_pedida_em = null,
    notes = concat_ws(E'\n', notes, 'Revisão <dd/mm>: <motivo>.') where id = '<id>';
  ```

## Passo 5 — Montar e gravar as fichas

Escrever `<pasta>/entrada.json` (formato no topo de `scripts/ficha.py`):

- `slug`: nome curto sem acento, hífens (`barbearia-goncalves`, `lila-borgonha`). Conferir que não existe:
  `select slug from businesses where slug in (...)`.
- `nome`: nome do negócio sem as palavras-chave que o Google costuma ter depois de " - " ou " | ".
- `core` / `desc`: a marca como aparece na logo (`Gonçalves`) e o complemento (`Barbearia`).
- `ramo`: `barbearia`, `salao`, `manicure`, `estetica` ou `sobrancelha` (a `category` do prospect).
- `capa`: 1, 2 ou 3 (`public/capas/<ramo>-<n>.webp`); variar entre negócios do mesmo ramo.
- `pros`: `[["Nome", true/false]]`, `true` para quem é o dono.
- `serv`: de 3 a 5 serviços `[nome, preço, duração em minutos]`. Barbearia padrão: Corte 45/30, Barba 35/30,
  Corte + barba 75/60 (+ Corte infantil 40/30 se as avaliações citarem crianças).
- `obs`: o que o Djonei precisa saber (WhatsApp diferente, preço citado, dono provável, avaliação negativa recente).

```bash
python -I .claude/skills/revisar-prospect/scripts/ficha.py "<pasta>"
```

Conferir a saída (bairro, profissionais, WhatsApp, dias com horário). Rodar o conteúdo de `<pasta>/update.sql` no
`execute_sql`: ele grava `demo_ficha` (com `conferida_em`) e limpa `ficha_pedida_em`. Conferir pelo `returning`
que todos foram gravados.

## Passo 6 — Resumo ao Djonei

Curto, sem detalhes técnicos:
- quantos ficaram **Pronto para demo** (nomes);
- quantos viraram concorrente (nome → sistema) e quantos saíram (nome → motivo);
- os que têm observação importante (nome → observação);
- se sobrou fila, quantos.

Lembrar que é só ir em Prospecção → **Sua vez** e clicar **Gerar demo** nos cartões **Pronto para demo**.
