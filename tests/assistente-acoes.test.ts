import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  ACOES, FORA_DO_ASSISTENTE, esquemaDaResposta, prepararContexto, validarAcoes, type QuemPergunta, type Retrato,
} from '../supabase/functions/perguntar-ajuda/acoes'

/**
 * Trava do assistente da ajuda: toda configuração que o painel grava precisa estar no catálogo de ações
 * (supabase/functions/perguntar-ajuda/acoes.ts) ou em FORA_DO_ASSISTENTE com o motivo, e toda ação do
 * catálogo precisa de um ramo no executor do banco (ajuda_ia_executar). Ver .claude/skills/acoes-do-assistente.
 */

const RAIZ = join(__dirname, '..')

/** Chamadas que só leem (não são configuração) */
const SO_LEITURA = new Set([
  'rpc:agenda_da_equipe', 'rpc:get_busy_ranges', 'rpc:clientes_do_negocio', 'rpc:historico_cliente', 'rpc:relatorio_negocio',
  'rpc:historico_config', 'rpc:meus_avisos',
  'rpc:ajuda_ia_executar', // o próprio assistente
])

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivos(caminho)
    return /\.tsx?$/.test(nome) ? [caminho] : []
  })
}

/** O que as telas do painel gravam: "tabela:operação" e "rpc:nome" */
function gravacoesDoPainel(): Map<string, string> {
  const achados = new Map<string, string>()
  const pastas = [join(RAIZ, 'src', 'app', '[negocio]', 'admin'), join(RAIZ, 'src', 'components', 'admin')]
  for (const arq of pastas.flatMap(arquivos)) {
    const fonte = readFileSync(arq, 'utf8')
    for (const m of fonte.matchAll(/\.from\('([a-z_]+)'\)\s*\.(insert|update|upsert|delete)\(/g)) achados.set(`${m[1]}:${m[2]}`, arq)
    for (const m of fonte.matchAll(/\.rpc\('([a-z_]+)'/g)) achados.set(`rpc:${m[1]}`, arq)
  }
  return achados
}

const coberto = (alvo: string, declarados: string[]) =>
  declarados.some((d) => d === alvo || (!d.includes(':') && alvo.startsWith(`${d}:`)) || (d.startsWith('rpc:') && d === alvo))

test('toda gravação do painel está no catálogo do assistente ou fora dele com motivo', () => {
  const declarados = [...ACOES.flatMap((a) => a.grava), ...FORA_DO_ASSISTENTE.flatMap((f) => f.grava ?? [])]
  for (const [alvo, arq] of gravacoesDoPainel()) {
    if (SO_LEITURA.has(alvo)) continue
    assert.ok(
      coberto(alvo, declarados),
      `${alvo} (${arq.replace(RAIZ, '')}) não está no catálogo do assistente: crie a ação em acoes.ts ou ponha em FORA_DO_ASSISTENTE com o motivo (skill acoes-do-assistente)`,
    )
  }
})

test('toda ação do catálogo tem um ramo no executor do banco', () => {
  const pasta = join(RAIZ, 'supabase', 'migrations')
  const ultima = readdirSync(pasta).sort().reverse()
    .map((n) => readFileSync(join(pasta, n), 'utf8'))
    .find((sql) => sql.includes('create or replace function public.ajuda_ia_executar'))
  assert.ok(ultima, 'nenhuma migração define ajuda_ia_executar')
  const ramos = new Set([...ultima!.matchAll(/when '([a-z_]+)' then/g)].map((m) => m[1]))
  for (const a of ACOES) assert.ok(ramos.has(a.tipo), `ação ${a.tipo} sem ramo em ajuda_ia_executar`)
  for (const r of ramos) assert.ok(ACOES.some((a) => a.tipo === r), `ramo ${r} do executor sem ação no catálogo`)
})

test('catálogo bem formado: tipos únicos, perfis e esquema estrito', () => {
  const tipos = ACOES.map((a) => a.tipo)
  assert.equal(new Set(tipos).size, tipos.length, 'tipo repetido')
  for (const a of ACOES) {
    assert.ok(a.perfis.length && a.descricao.length > 20 && a.titulo && a.grava.length, `ação ${a.tipo} incompleta`)
    assert.ok(!('tipo' in a.parametros), `ação ${a.tipo}: parâmetro "tipo" é reservado`)
  }
  for (const perfil of ['dono', 'profissional', 'recepcao'] as const) {
    const json = JSON.stringify(esquemaDaResposta(perfil))
    assert.ok(!json.includes('"maxItems"') && !json.includes('"minimum"'), 'esquema estrito não aceita maxItems/minimum')
  }
})

/* ---------- Validação com um negócio de exemplo ---------- */

const RETRATO: Retrato = {
  negocio: { antecedencia_minutos: 60, janela_dias: 30, cancelar_ate_horas: 1, booking_guest: true, booking_account: false },
  profissionais: [
    { id: 'id-ana', nome: 'Ana', ativo: true, acesso: 'gerenciar_equipe', dono: true, tem_acesso: true },
    { id: 'id-beto', nome: 'Beto', ativo: true, acesso: 'propria', dono: false, tem_acesso: true },
  ],
  comissoes: [{ profissional: 'id-beto', percentual: 40 }],
  servicos: [{ id: 'id-corte', nome: 'Corte', preco: 50, duracao: 30, intervalo: 0, ativo: true, descricao: null }],
  servicos_profissional: [
    { profissional: 'id-ana', servico: 'id-corte', faz: true, preco: null, duracao: null },
    { profissional: 'id-beto', servico: 'id-corte', faz: true, preco: null, duracao: null },
  ],
  horarios: [{ profissional: 'id-beto', dia: 1, atende: true, manha: ['09:00', '12:00'], tarde: ['13:00', '19:00'], grade: 30 }],
  acessos: [],
  meus_avisos: { equipe: true, pode_equipe: true, tem_profissional: true, eventos: ['novo', 'cancelado', 'remarcado'] },
}
const ctx = (quem: Partial<QuemPergunta> = {}) =>
  prepararContexto(RETRATO, { perfil: 'dono', profissional: 'id-ana', acesso: 'gerenciar_equipe', ...quem }, '2026-12-16')

test('assistente: dono muda regras e comissão de uma vez, só o que muda', () => {
  const r = validarAcoes([
    { tipo: 'regras', antecedencia_minutos: null, janela_dias: 21, cancelar_ate_horas: 1 },
    { tipo: 'comissao', itens: [{ profissional: 'P1', percentual: 35 }, { profissional: 'P2', percentual: 40 }] },
  ], ctx())
  assert.deepEqual(r.problemas, [])
  assert.deepEqual(r.acoes, [
    { tipo: 'regras', antecedencia_minutos: null, janela_dias: 21, cancelar_ate_horas: null },
    { tipo: 'comissao', itens: [{ profissional: 'id-ana', percentual: 35 }] },
  ])
  assert.deepEqual(r.cartoes[0].linhas, ['Agenda aberta até: 30 dias → 21 dias'])
  assert.deepEqual(r.cartoes[1].linhas, ['Ana: sem comissão → 35%'])
})

test('assistente: valores fora do permitido viram problema, não ação', () => {
  const r = validarAcoes([
    { tipo: 'regras', antecedencia_minutos: null, janela_dias: 400, cancelar_ate_horas: null },
    { tipo: 'comissao', itens: [{ profissional: 'P9', percentual: 10 }] },
    { tipo: 'modo_confirmacao', sem_conta: false, com_conta: false },
  ], ctx())
  assert.equal(r.acoes.length, 0)
  assert.equal(r.problemas.length, 3)
})

test('assistente: profissional só mexe no que é dele; recepção não muda configuração', () => {
  const beto = ctx({ perfil: 'profissional', profissional: 'id-beto', acesso: 'propria' })
  const proprio = validarAcoes([{ tipo: 'horario_atendimento', profissional: 'P2', dias: [{ dia: 6, atende: true, manha: { inicio: '08:00', fim: '12:00' }, tarde: null, grade: null }] }], beto)
  assert.equal(proprio.acoes.length, 1)
  assert.deepEqual((proprio.acoes[0] as { dias: unknown[] }).dias, [{ dia: 6, atende: true, manha: ['08:00', '12:00'], tarde: null, grade: null }])
  const alheio = validarAcoes([{ tipo: 'horario_atendimento', profissional: 'P1', dias: [{ dia: 6, atende: false, manha: null, tarde: null, grade: null }] }], beto)
  assert.equal(alheio.acoes.length, 0)
  const comissao = validarAcoes([{ tipo: 'comissao', itens: [{ profissional: 'P2', percentual: 90 }] }], beto)
  assert.equal(comissao.acoes.length + comissao.problemas.length, 0, 'ação fora do perfil é ignorada')
  const recepcao = ctx({ perfil: 'recepcao', profissional: null, acesso: 'gerenciar_equipe' })
  assert.equal(validarAcoes([{ tipo: 'regras', antecedencia_minutos: 0, janela_dias: null, cancelar_ate_horas: null }], recepcao).acoes.length, 0)
  const ausencia = validarAcoes([{ tipo: 'criar_ausencia', profissionais: ['P1', 'P2'], data_inicio: '2026-12-24', data_fim: '2026-12-26', dia_inteiro: true, inicio: null, fim: null, motivo: 'Natal' }], recepcao)
  assert.equal(ausencia.acoes.length, 1)
  assert.deepEqual(ausencia.cartoes[0].linhas, ['Quem: Ana, Beto', 'Quando: 24/12/2026 a 26/12/2026, dia inteiro', 'Motivo: Natal'])
})

test('assistente: avisos no celular de quem pergunta', () => {
  const r = validarAcoes([{ tipo: 'meus_avisos', escopo: 'meus', eventos: ['novo', 'remarcado'] }], ctx())
  assert.deepEqual(r.problemas, [])
  assert.deepEqual(r.acoes, [{ tipo: 'meus_avisos', escopo: 'meus', eventos: ['novo', 'remarcado'] }])
  assert.deepEqual(r.cartoes[0].linhas, [
    'De quem: toda a equipe → só os meus agendamentos',
    'Quais: novo agendamento, cancelamento, remarcação → novo agendamento, remarcação',
  ])
  // Sem mudança: nada a confirmar
  assert.equal(validarAcoes([{ tipo: 'meus_avisos', escopo: 'equipe', eventos: null }], ctx()).acoes.length, 0)
  // Só a própria agenda: não pode pedir os da equipe
  const beto = prepararContexto(
    { ...RETRATO, meus_avisos: { equipe: false, pode_equipe: false, tem_profissional: true, eventos: ['novo'] } },
    { perfil: 'profissional', profissional: 'id-beto', acesso: 'propria' }, '2026-12-16')
  assert.equal(validarAcoes([{ tipo: 'meus_avisos', escopo: 'equipe', eventos: null }], beto).problemas.length, 1)
})
