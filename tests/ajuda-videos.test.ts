import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARTIGOS } from '../src/conteudo/ajuda'
import { impressaoDoVideo } from '../src/lib/ajuda/videos'
import { VIDEOS_A_GRAVAR } from '../src/conteudo/ajuda/videos-a-gravar'

/**
 * Trava dos vídeos da Ajuda: mudou o texto de uma seção que o vídeo mostra, a publicação para até alguém decidir.
 * - O vídeo precisa ser refeito: preencher `refazer` com o que mudou e atualizar `conferido`.
 * - Não precisa (a mudança não aparece no vídeo): só atualizar `conferido` e dizer o motivo no commit.
 * Ver .claude/skills/ajuda-do-painel/SKILL.md, seção "Vídeos".
 */

for (const artigo of ARTIGOS) for (const video of artigo.videos ?? []) {

  test(`vídeo "${video.titulo}" (${artigo.slug}): seções cobertas existem`, () => {
    assert.ok(video.cobre.length > 0, 'o vídeo precisa dizer quais seções mostra (cobre)')
    for (const id of video.cobre) {
      assert.ok(artigo.secoes.some((s) => s.id === id), `seção "${id}" não existe no artigo ${artigo.slug}`)
    }
  })

  test(`vídeo "${video.titulo}" (${artigo.slug}): texto conferido`, () => {
    const atual = impressaoDoVideo(artigo, video)
    assert.equal(
      video.conferido,
      atual,
      `O texto das seções ${video.cobre.join(', ')} mudou desde que o vídeo foi conferido. ` +
        `Decida: o vídeo precisa ser refeito? Sim → refazer: '<o que mudou>' e conferido: '${atual}'. ` +
        `Não → só conferido: '${atual}', com o motivo no commit.`,
    )
  })
}

/**
 * Seções que já passaram pela pergunta "isto precisa de vídeo?". Seção nova (ou artigo novo) faz o teste falhar:
 * decidir se ganha vídeo (sim → incluir em src/conteudo/ajuda/videos-a-gravar.ts) e só então incluir aqui.
 */
const SECOES_CONHECIDAS: Record<string, string[]> = {
  'agenda': ['como-ler', 'marcar', 'detalhes', 'remarcar', 'cancelar', 'falta', 'feriados', 'avisos', 'quem-ve'],
  'clientes': ['lista', 'situacao', 'buscar', 'ficha', 'whatsapp', 'observacao'],
  'relatorios': ['de-onde-vem', 'periodo', 'resumo', 'graficos', 'comissao', 'quem-ve'],
  'ausencias': ['o-que-e', 'registrar', 'marcados', 'consultar', 'apagar', 'quem-pode'],
  'historico': ['o-que-aparece', 'filtros', 'atalhos', 'quem-ve'],
  'servicos': ['como-funciona', 'cadastrar', 'preco-diferente', 'intervalo', 'mudar-preco', 'tirar-do-site', 'profissional', 'quem-pode'],
  'equipe': ['lista', 'adicionar', 'horarios', 'foto', 'servicos', 'acesso', 'recepcao', 'comissao', 'desativar', 'quem-pode'],
  'meu-site': ['confirmar', 'regras', 'tema', 'logo', 'icone', 'qr-code', 'capa', 'outras-telas'],
}

test('seção nova na Ajuda passou pela decisão do vídeo', () => {
  const novas = ARTIGOS.flatMap((a) =>
    a.secoes.filter((s) => !(SECOES_CONHECIDAS[a.slug] ?? []).includes(s.id)).map((s) => `${a.slug}#${s.id}`),
  )
  assert.deepEqual(
    novas,
    [],
    `Seção nova na Ajuda: ${novas.join(', ')}. Precisa de vídeo? Sim → incluir em videos-a-gravar.ts. ` +
      'Depois, incluir a seção em SECOES_CONHECIDAS (tests/ajuda-videos.test.ts).',
  )
})

test('vídeos a gravar apontam para seções que existem', () => {
  for (const v of VIDEOS_A_GRAVAR) {
    const artigo = ARTIGOS.find((a) => a.slug === v.artigo)
    assert.ok(artigo, `artigo "${v.artigo}" não existe`)
    for (const id of v.secoes) assert.ok(artigo.secoes.some((s) => s.id === id), `seção "${id}" não existe em ${v.artigo}`)
  }
})

test('vídeos da Ajuda apontam para um arquivo do bucket (<nome>-<impressão>)', () => {
  for (const a of ARTIGOS) {
    for (const v of a.videos ?? []) {
      assert.match(v.arquivo, /^[a-z0-9-]+-[0-9a-f]{8}$/, `${a.slug}: use o valor impresso pelo publicar.py`)
    }
    const titulos = (a.videos ?? []).map((v) => v.titulo)
    assert.equal(new Set(titulos).size, titulos.length, `${a.slug}: dois vídeos com o mesmo título`)
  }
})
