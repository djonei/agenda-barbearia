import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARTIGOS } from '../src/conteudo/ajuda'
import { normalizarResposta, textoDaAjudaParaIA } from '../src/lib/ajuda/texto-ia'

test('assistente: cada perfil recebe só os artigos que pode ver, com as referências das seções', () => {
  const dono = textoDaAjudaParaIA(ARTIGOS, 'dono')
  const recepcao = textoDaAjudaParaIA(ARTIGOS, 'recepcao')
  assert.ok(dono.includes('[relatorios#comissao]'), 'dono recebe Relatórios')
  assert.ok(!recepcao.includes('[relatorios'), 'recepção não recebe Relatórios')
  assert.ok(recepcao.includes('[agenda]'), 'recepção recebe a Agenda')
  for (const a of ARTIGOS) {
    for (const s of a.secoes) {
      if (!s.perfis || s.perfis.includes('dono')) {
        if (!a.perfis || a.perfis.includes('dono')) assert.ok(dono.includes(`[${a.slug}#${s.id}]`), `${a.slug}#${s.id}`)
      }
    }
  }
  assert.ok(dono.length < 80_000, 'texto da ajuda grande demais para mandar inteiro a cada pergunta')
})

test('assistente: resposta ajustada ao formato da ajuda (listas em bloco próprio)', () => {
  assert.equal(
    normalizarResposta('Faça assim:\n1) Abra **Equipe**\n2) Toque no nome\nPronto.'),
    'Faça assim:\n\n1. Abra **Equipe**\n2. Toque no nome\n\nPronto.',
  )
  assert.equal(normalizarResposta('Opções:\n* Ver\n* Gerenciar'), 'Opções:\n\n- Ver\n- Gerenciar')
  assert.equal(normalizarResposta('Um.\n\n\n\nDois.'), 'Um.\n\nDois.')
})
