import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comNovaTentativa, naFila } from '../src/lib/demo-prospect'

const limite = new Error('openai: Rate limit reached for gpt-image-2 (for limit gpt-image) ... Please try again in 3s. Visit ...')

test('limite da OpenAI: espera o tempo indicado e tenta de novo', async () => {
  const esperas: number[] = []
  let vezes = 0
  const r = await comNovaTentativa(async () => { if (++vezes < 3) throw limite; return 'ok' }, async (ms) => { esperas.push(ms) })
  assert.equal(r, 'ok')
  assert.deepEqual(esperas, [5000, 5000])
})

test('limite da OpenAI: desiste depois de 3 novas tentativas', async () => {
  let vezes = 0
  await assert.rejects(comNovaTentativa(async () => { vezes++; throw limite }, async () => {}), /Rate limit/)
  assert.equal(vezes, 4)
})

test('outro erro não tenta de novo', async () => {
  let vezes = 0
  await assert.rejects(comNovaTentativa(async () => { vezes++; throw new Error('sem_chave') }, async () => {}), /sem_chave/)
  assert.equal(vezes, 1)
})

test('fila: uma de cada vez, e um erro não trava as seguintes', async () => {
  const ordem: string[] = []
  const passo = (nome: string, falha = false) => async () => {
    ordem.push(`${nome}:inicio`)
    await new Promise((r) => setTimeout(r, 5))
    ordem.push(`${nome}:fim`)
    if (falha) throw new Error(nome)
  }
  const a = naFila(passo('a', true))
  const b = naFila(passo('b'))
  await assert.rejects(a, /a/)
  await b
  assert.deepEqual(ordem, ['a:inicio', 'a:fim', 'b:inicio', 'b:fim'])
})

test('falha de rede (aba em segundo plano): tenta de novo depois de 3 s', async () => {
  let vezes = 0
  const esperas: number[] = []
  const r = await comNovaTentativa(async () => { if (++vezes < 2) throw new Error('TypeError: Failed to fetch'); return 'ok' }, async (ms) => { esperas.push(ms) })
  assert.equal(r, 'ok')
  assert.deepEqual(esperas, [3000])
})
