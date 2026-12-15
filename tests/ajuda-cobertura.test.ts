import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { ARTIGOS, artigoDaTela } from '../src/conteudo/ajuda'

/**
 * Trava da Central de Ajuda: toda tela do painel precisa do "?" ligado a um artigo,
 * e todo artigo precisa apontar para uma tela que existe. Ver .claude/skills/ajuda-do-painel/SKILL.md.
 */

const PAINEL = join(__dirname, '..', 'src', 'app', '[negocio]', 'admin')

/** Telas que não levam o "?", com o motivo */
const SEM_AJUDA: Record<string, string> = {
  'ajuda/page.tsx': 'é a própria Central de Ajuda',
  'ajuda/[artigo]/page.tsx': 'é a própria Central de Ajuda',
  'bloqueios/page.tsx': 'endereço antigo, só redireciona para Ausências',
}

function telas(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
    const caminho = join(pasta, item.name)
    if (item.isDirectory()) return telas(caminho)
    return item.name === 'page.tsx' ? [relative(PAINEL, caminho).split(sep).join('/')] : []
  })
}

const TELAS = telas(PAINEL)
const ATALHO = /<AtalhoAjuda\s+tela="([^"]+)"/g
const atalhos = (tela: string) => [...readFileSync(join(PAINEL, tela), 'utf8').matchAll(ATALHO)].map((m) => m[1])

test('toda tela do painel tem o "?" ligado a um artigo da ajuda', () => {
  for (const tela of TELAS) {
    if (SEM_AJUDA[tela]) continue
    const usados = atalhos(tela)
    assert.ok(
      usados.length > 0,
      `${tela} não tem o "?" da ajuda: crie o artigo e ponha <AtalhoAjuda tela="..."/> ao lado do título (ou inclua em SEM_AJUDA com o motivo)`,
    )
    for (const t of usados) assert.ok(artigoDaTela(t), `${tela}: nenhum artigo tem tela "${t}"`)
  }
})

test('as exceções ainda existem', () => {
  for (const tela of Object.keys(SEM_AJUDA)) assert.ok(TELAS.includes(tela), `SEM_AJUDA cita ${tela}, que não existe mais`)
})

test('todo artigo aponta para uma tela que usa o "?"', () => {
  const usadas = new Set(TELAS.flatMap(atalhos))
  for (const a of ARTIGOS) {
    assert.ok(a.tela, `artigo ${a.slug} sem tela`)
    assert.ok(usadas.has(a.tela!), `artigo ${a.slug}: nenhuma tela tem <AtalhoAjuda tela="${a.tela}"/>`)
  }
})

test('artigos bem formados: slugs e seções únicos, perguntas apontam para seções que existem', () => {
  const slugs = ARTIGOS.map((a) => a.slug)
  assert.equal(new Set(slugs).size, slugs.length, 'slug de artigo repetido')
  for (const a of ARTIGOS) {
    const ids = a.secoes.map((s) => s.id)
    assert.equal(new Set(ids).size, ids.length, `${a.slug}: seção com id repetido`)
    assert.ok(a.resumo.trim(), `${a.slug}: sem resumo`)
    for (const s of a.secoes) assert.ok(s.texto.trim(), `${a.slug}#${s.id}: seção sem texto`)
    for (const p of a.perguntas) assert.ok(ids.includes(p.secao), `${a.slug}: pergunta "${p.pergunta}" aponta para #${p.secao}, que não existe`)
  }
})
