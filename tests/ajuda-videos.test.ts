import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARTIGOS } from '../src/conteudo/ajuda'
import { impressaoDoVideo } from '../src/lib/ajuda/videos'

/**
 * Trava dos vídeos da Ajuda: mudou o texto de uma seção que o vídeo mostra, a publicação para até alguém decidir.
 * - O vídeo precisa ser refeito: preencher `refazer` com o que mudou e atualizar `conferido`.
 * - Não precisa (a mudança não aparece no vídeo): só atualizar `conferido` e dizer o motivo no commit.
 * Ver .claude/skills/ajuda-do-painel/SKILL.md, seção "Vídeos".
 */

for (const artigo of ARTIGOS.filter((a) => a.video)) {
  const video = artigo.video!

  test(`vídeo "${video.titulo}" (${artigo.slug}): seções cobertas existem`, () => {
    assert.ok(video.cobre.length > 0, 'o vídeo precisa dizer quais seções mostra (cobre)')
    for (const id of video.cobre) {
      assert.ok(artigo.secoes.some((s) => s.id === id), `seção "${id}" não existe no artigo ${artigo.slug}`)
    }
  })

  test(`vídeo "${video.titulo}" (${artigo.slug}): texto conferido`, () => {
    const atual = impressaoDoVideo(artigo)
    assert.equal(
      video.conferido,
      atual,
      `O texto das seções ${video.cobre.join(', ')} mudou desde que o vídeo foi conferido. ` +
        `Decida: o vídeo precisa ser refeito? Sim → refazer: '<o que mudou>' e conferido: '${atual}'. ` +
        `Não → só conferido: '${atual}', com o motivo no commit.`,
    )
  })
}
