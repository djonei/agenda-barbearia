/**
 * Catálogo de ações do assistente da ajuda: todas as configurações do painel que ele pode fazer pela conversa.
 *
 * Cada ação diz à IA quando usar, quem pode, quais parâmetros (JSON Schema estrito) e como conferir a proposta
 * contra os dados reais do negócio (códigos P1, S1, A1 → ids; faixas; o que muda). A proposta validada fica
 * guardada na pergunta e só é aplicada quando a pessoa toca em Confirmar (ajuda_ia_executar, no banco, com as
 * permissões dela). Para cada `tipo` daqui existe um ramo em ajuda_ia_executar (supabase/migrations).
 *
 * Mudou ou criou uma configuração no painel? Siga a skill `acoes-do-assistente` (.claude/skills/).
 * Arquivo sem nada do Deno: os testes (tests/assistente-acoes.test.ts) importam direto.
 */

export type Perfil = 'dono' | 'profissional' | 'recepcao'
type Acesso = 'propria' | 'ver_equipe' | 'gerenciar_equipe'

/** Retrato do negócio devolvido por assistente_contexto (já limitado ao que a pessoa pode ver) */
export interface Retrato {
  negocio: { antecedencia_minutos: number; janela_dias: number; cancelar_ate_horas: number; booking_guest: boolean; booking_account: boolean }
  profissionais: { id: string; nome: string; ativo: boolean; acesso: Acesso | null; dono: boolean | null; tem_acesso: boolean }[]
  comissoes: { profissional: string; percentual: number }[]
  servicos: { id: string; nome: string; preco: number; duracao: number; intervalo: number; ativo: boolean; descricao: string | null }[]
  servicos_profissional: { profissional: string; servico: string; faz: boolean; preco: number | null; duracao: number | null }[]
  horarios: { profissional: string; dia: number; atende: boolean; manha: [string, string] | null; tarde: [string, string] | null; grade: number }[]
  acessos: { id: string; nome: string | null; email: string; acesso: Acesso }[]
  /** Avisos no celular de quem pergunta (nulo se não é da equipe, ex.: suporte) */
  meus_avisos?: MeusAvisos | null
}

export type EventoAviso = 'novo' | 'cancelado' | 'remarcado'
export interface MeusAvisos { equipe: boolean; pode_equipe: boolean; tem_profissional: boolean; eventos: EventoAviso[] }
const NOME_EVENTO: Record<EventoAviso, string> = { novo: 'novo agendamento', cancelado: 'cancelamento', remarcado: 'remarcação' }
const fmtEventos = (e: EventoAviso[]) => (e.length ? (['novo', 'cancelado', 'remarcado'] as const).filter((x) => e.includes(x)).map((x) => NOME_EVENTO[x]).join(', ') : 'nenhum')
const fmtDeQuem = (a: MeusAvisos, equipe: boolean) => (equipe ? 'toda a equipe' : a.tem_profissional ? 'só os meus agendamentos' : 'nenhum da equipe')

/** Quem pergunta: perfil, profissional ligado ao login (se houver) e acesso à agenda */
export interface QuemPergunta { perfil: Perfil; profissional: string | null; acesso: Acesso | null }

/** Retrato com códigos curtos (P1, S1, A1), que a IA usa no lugar dos ids */
export interface Contexto {
  quem: QuemPergunta
  r: Retrato
  hoje: string
  prof: Map<string, Retrato['profissionais'][number]>
  serv: Map<string, Retrato['servicos'][number]>
  aces: Map<string, Retrato['acessos'][number]>
  codigoProf: Map<string, string>
  codigoServ: Map<string, string>
}

export function prepararContexto(r: Retrato, quem: QuemPergunta, hoje: string): Contexto {
  const prof = new Map(r.profissionais.map((p, i) => [`P${i + 1}`, p]))
  const serv = new Map(r.servicos.map((s, i) => [`S${i + 1}`, s]))
  const aces = new Map(r.acessos.map((a, i) => [`A${i + 1}`, a]))
  return {
    quem, r, hoje, prof, serv, aces,
    codigoProf: new Map([...prof].map(([c, p]) => [p.id, c])),
    codigoServ: new Map([...serv].map(([c, s]) => [s.id, c])),
  }
}

/* ---------- Texto ---------- */

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
export const fmtMinutos = (m: number) =>
  m === 0 ? 'sem antecedência' : m % 1440 === 0 ? plural(m / 1440, 'dia', 'dias') : m % 60 === 0 ? plural(m / 60, 'hora', 'horas') : plural(m, 'minuto', 'minutos')
const fmtCancelar = (h: number) => (h === 0 ? 'até a hora do horário' : `${h % 24 === 0 ? plural(h / 24, 'dia', 'dias') : plural(h, 'hora', 'horas')} antes`)
const fmtPercentual = (p: number | null | undefined) => (p == null ? 'sem comissão' : `${String(p).replace('.', ',')}%`)
const fmtReais = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`
const fmtSimNao = (b: boolean) => (b ? 'sim' : 'não')
const NOME_ACESSO: Record<Acesso, string> = {
  propria: 'só a própria agenda',
  ver_equipe: 'vê a agenda da equipe',
  gerenciar_equipe: 'gerencia a agenda da equipe',
}
const fmtData = (iso: string) => iso.split('-').reverse().join('/')
const fmtTurno = (t: [string, string] | null) => (t ? `${t[0]}–${t[1]}` : null)
function fmtDia(h: { atende: boolean; manha: [string, string] | null; tarde: [string, string] | null; grade?: number | null }) {
  if (!h.atende) return 'não atende'
  const turnos = [fmtTurno(h.manha), fmtTurno(h.tarde)].filter(Boolean).join(' e ')
  return `${turnos || 'sem turno'}${h.grade ? ` (horários de ${h.grade} em ${h.grade} min)` : ''}`
}

/** Configurações atuais do negócio, em texto, para a IA (com os códigos) */
export function textoDoContexto(ctx: Contexto): string {
  const { r } = ctx
  const comissao = new Map(r.comissoes.map((c) => [c.profissional, Number(c.percentual)]))
  const linhas: string[] = []
  linhas.push(`Hoje é ${ctx.hoje} (${DIAS[new Date(ctx.hoje + 'T12:00:00').getDay()]}).`)
  linhas.push(`Regras: antecedência mínima ${fmtMinutos(r.negocio.antecedencia_minutos)}; agenda aberta até ${plural(r.negocio.janela_dias, 'dia', 'dias')}; cliente cancela ou remarca ${fmtCancelar(r.negocio.cancelar_ate_horas)}.`)
  linhas.push(`Como o cliente confirma: sem conta (nome e telefone) ${fmtSimNao(r.negocio.booking_guest)}; com conta ${fmtSimNao(r.negocio.booking_account)}.`)
  linhas.push('\nProfissionais:')
  for (const [c, p] of ctx.prof) {
    const extra = [
      p.ativo ? 'ativo' : 'pausado (fora do site)',
      p.dono ? 'dono' : p.tem_acesso ? `acesso: ${NOME_ACESSO[p.acesso ?? 'propria']}` : 'sem acesso ao painel',
      `comissão ${fmtPercentual(comissao.get(p.id))}`,
      p.id === ctx.quem.profissional ? 'é quem está perguntando' : null,
    ].filter(Boolean).join('; ')
    linhas.push(`${c}: ${p.nome} (${extra})`)
  }
  linhas.push('\nServiços do negócio (catálogo):')
  for (const [c, s] of ctx.serv) {
    linhas.push(`${c}: ${s.nome} — ${fmtReais(Number(s.preco))}, ${s.duracao} min, intervalo depois ${s.intervalo} min${s.ativo ? '' : ', inativo (fora do site)'}${s.descricao ? ` — "${s.descricao}"` : ''}`)
  }
  linhas.push('\nServiços de cada profissional (sem preço/duração próprios = usa os do catálogo):')
  for (const [c, p] of ctx.prof) {
    const itens = r.servicos_profissional.filter((x) => x.profissional === p.id).map((x) => {
      const cs = ctx.codigoServ.get(x.servico) ?? '?'
      const proprios = [x.preco != null ? `preço próprio ${fmtReais(Number(x.preco))}` : null, x.duracao != null ? `duração própria ${x.duracao} min` : null].filter(Boolean)
      return `${cs} ${x.faz ? 'faz' : 'não faz'}${proprios.length ? ` (${proprios.join(', ')})` : ''}`
    })
    linhas.push(`${c}: ${itens.join('; ') || 'nenhum'}`)
  }
  linhas.push('\nHorários de atendimento:')
  for (const [c, p] of ctx.prof) {
    const dias = r.horarios.filter((h) => h.profissional === p.id).sort((a, b) => a.dia - b.dia)
    linhas.push(`${c}: ${dias.map((h) => `${DIAS[h.dia]} ${fmtDia(h)}`).join('; ') || 'sem horários'}`)
  }
  if (ctx.aces.size) {
    linhas.push('\nRecepção e outros acessos ao painel:')
    for (const [c, a] of ctx.aces) linhas.push(`${c}: ${a.nome ?? a.email} (${a.email}) — ${NOME_ACESSO[a.acesso]}`)
  }
  const av = r.meus_avisos
  if (av) {
    linhas.push(`\nAvisos no celular de quem pergunta (feitos pelo cliente): de quem: ${fmtDeQuem(av, av.equipe)}${av.pode_equipe ? '' : ' (só vê a própria agenda, não pode receber os da equipe)'}; quais: ${fmtEventos(av.eventos)}.`)
  }
  return linhas.join('\n')
}

/* ---------- Esquemas ---------- */

type Esquema = Record<string, unknown>
const texto = { type: 'string' }
const textoOuNulo = { type: ['string', 'null'] }
const inteiroOuNulo = { type: ['integer', 'null'] }
const numeroOuNulo = { type: ['number', 'null'] }
const simNaoOuNulo = { type: ['boolean', 'null'] }
const lista = (items: Esquema) => ({ type: 'array', items })
const objeto = (properties: Record<string, Esquema>): Esquema => ({
  type: 'object', additionalProperties: false, required: Object.keys(properties), properties,
})
const turno = { anyOf: [{ type: 'null' }, objeto({ inicio: texto, fim: texto })] }

/* ---------- Validação ---------- */

type Bruta = Record<string, unknown>
export type Resultado = { acao: Record<string, unknown>; linhas: string[] } | { erro: string } | null

const inteiroEntre = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null)
const numeroEntre = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 100) / 100 : null)
const hora = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null)
const data = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00')) ? v : null)
const nomeOk = (v: unknown, max = 60) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null)
const emailOk = (v: unknown) => (typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? v.trim().toLowerCase() : null)

/** Profissional que a pessoa pode alterar nas ações "da própria agenda" */
function podeNoProfissional(ctx: Contexto, id: string, precisaGerenciar = false) {
  const q = ctx.quem
  if (q.perfil === 'dono') return true
  if (id === q.profissional) return true
  return precisaGerenciar && q.acesso === 'gerenciar_equipe'
}

/* ---------- Catálogo ---------- */

export interface Acao {
  tipo: string
  /** Onde fica no painel (aparece no cartão de confirmação) */
  titulo: string
  /** Para a IA: o que faz e quando usar */
  descricao: string
  /** Quem pode pedir (o banco confere de novo ao executar) */
  perfis: Perfil[]
  parametros: Record<string, Esquema>
  /** O que as telas gravam e esta ação também faz ("tabela:operação" ou "rpc:nome"), para a trava de cobertura */
  grava: string[]
  validar: (p: Bruta, ctx: Contexto) => Resultado
}

export const ACOES: Acao[] = [
  {
    tipo: 'regras',
    titulo: 'Meu site → Regras de agendamento',
    descricao: 'Mudar as regras do agendamento pelo site: antecedência mínima (0 a 10080 minutos), até quantos dias à frente a agenda fica aberta (1 a 365) e até quantas horas antes o cliente cancela ou remarca sozinho (0 a 168). Preencha só o que muda; o resto nulo. Converta: horas→minutos na antecedência, semanas→dias na agenda, dias→horas no cancelamento.',
    perfis: ['dono'],
    parametros: { antecedencia_minutos: inteiroOuNulo, janela_dias: inteiroOuNulo, cancelar_ate_horas: inteiroOuNulo },
    grava: ['businesses:update'],
    validar: (p, ctx) => {
      const n = ctx.r.negocio
      const fora = (v: unknown, min: number, max: number) => v != null && inteiroEntre(v, min, max) === null
      if (fora(p.antecedencia_minutos, 0, 10080) || fora(p.janela_dias, 1, 365) || fora(p.cancelar_ate_horas, 0, 168)) {
        return { erro: 'Fora do permitido: antecedência até 7 dias, agenda aberta de 1 a 365 dias, cancelamento até 7 dias antes.' }
      }
      // Só o que muda; o resto vai nulo (o banco mantém)
      const muda = (v: unknown, atual: number) => (typeof v === 'number' && v !== atual ? v : null)
      const ant = muda(p.antecedencia_minutos, n.antecedencia_minutos)
      const jan = muda(p.janela_dias, n.janela_dias)
      const can = muda(p.cancelar_ate_horas, n.cancelar_ate_horas)
      const linhas = [
        ant !== null ? `Antecedência mínima: ${fmtMinutos(n.antecedencia_minutos)} → ${fmtMinutos(ant)}` : null,
        jan !== null ? `Agenda aberta até: ${plural(n.janela_dias, 'dia', 'dias')} → ${plural(jan, 'dia', 'dias')}` : null,
        can !== null ? `Cliente cancela ou remarca: ${fmtCancelar(n.cancelar_ate_horas)} → ${fmtCancelar(can)}` : null,
      ].filter((l): l is string => !!l)
      if (!linhas.length) return null
      return { acao: { antecedencia_minutos: ant, janela_dias: jan, cancelar_ate_horas: can }, linhas }
    },
  },
  {
    tipo: 'modo_confirmacao',
    titulo: 'Meu site → Como o cliente confirma o horário',
    descricao: 'Ligar ou desligar as formas de o cliente confirmar o horário no site: sem conta (só nome e telefone) e com conta (cadastro com e-mail). Pelo menos uma fica ligada. Nulo = não muda.',
    perfis: ['dono'],
    parametros: { sem_conta: simNaoOuNulo, com_conta: simNaoOuNulo },
    grava: ['businesses:update'],
    validar: (p, ctx) => {
      const n = ctx.r.negocio
      const sem = typeof p.sem_conta === 'boolean' ? p.sem_conta : n.booking_guest
      const com = typeof p.com_conta === 'boolean' ? p.com_conta : n.booking_account
      if (!sem && !com) return { erro: 'Pelo menos uma forma de confirmar precisa ficar ligada.' }
      const linhas = [
        sem !== n.booking_guest ? `Sem conta (nome e telefone): ${fmtSimNao(n.booking_guest)} → ${fmtSimNao(sem)}` : null,
        com !== n.booking_account ? `Com conta: ${fmtSimNao(n.booking_account)} → ${fmtSimNao(com)}` : null,
      ].filter((l): l is string => !!l)
      if (!linhas.length) return null
      return { acao: { sem_conta: sem, com_conta: com }, linhas }
    },
  },
  {
    tipo: 'comissao',
    titulo: 'Equipe → profissional → Comissão',
    descricao: 'Definir a comissão (percentual de 0 a 100 sobre o preço dos serviços) de um ou mais profissionais. percentual nulo = tirar a comissão. "Todos"/"a equipe" = todos os profissionais da lista.',
    perfis: ['dono'],
    parametros: { itens: lista(objeto({ profissional: texto, percentual: numeroOuNulo })) },
    grava: ['comissoes:upsert', 'comissoes:delete'],
    validar: (p, ctx) => {
      const atual = new Map(ctx.r.comissoes.map((c) => [c.profissional, Number(c.percentual)]))
      const itens = new Map<string, { profissional: string; percentual: number | null; linha: string }>()
      for (const it of (p.itens as Bruta[]) ?? []) {
        const prof = ctx.prof.get(String(it?.profissional))
        if (!prof) return { erro: `Profissional ${String(it?.profissional)} não encontrado.` }
        const pct = it.percentual === null ? null : numeroEntre(it.percentual, 0, 100)
        if (it.percentual !== null && pct === null) return { erro: 'A comissão precisa ser um percentual de 0 a 100.' }
        if ((atual.get(prof.id) ?? null) === pct) continue
        itens.set(prof.id, { profissional: prof.id, percentual: pct, linha: `${prof.nome}: ${fmtPercentual(atual.get(prof.id))} → ${fmtPercentual(pct)}` })
      }
      if (!itens.size) return null
      return { acao: { itens: [...itens.values()].map(({ profissional, percentual }) => ({ profissional, percentual })) }, linhas: [...itens.values()].map((i) => i.linha) }
    },
  },
  {
    tipo: 'criar_servico',
    titulo: 'Serviços → Novo serviço',
    descricao: 'Criar um serviço no catálogo do negócio: nome, preço (R$), duração (5 a 720 min), intervalo depois do atendimento (0 a 120 min, nulo = 0), descrição opcional e quais profissionais fazem (códigos P; "todos" = todos). Pergunte o que faltar (preço e duração são obrigatórios).',
    perfis: ['dono'],
    parametros: { nome: texto, preco: { type: 'number' }, duracao: { type: 'integer' }, intervalo: inteiroOuNulo, descricao: textoOuNulo, profissionais: lista(texto) },
    grava: ['catalogo_servicos:insert', 'services:insert'],
    validar: (p, ctx) => {
      const nome = nomeOk(p.nome, 80)
      const preco = numeroEntre(p.preco, 0, 100000)
      const duracao = inteiroEntre(p.duracao, 5, 720)
      const intervalo = p.intervalo == null ? 0 : inteiroEntre(p.intervalo, 0, 120)
      if (!nome || preco === null || duracao === null || intervalo === null) return { erro: 'Serviço precisa de nome, preço e duração entre 5 e 720 minutos.' }
      if ([...ctx.serv.values()].some((s) => s.nome.trim().toLowerCase() === nome.toLowerCase())) return { erro: `Já existe um serviço chamado ${nome}.` }
      const profs: { id: string; nome: string }[] = []
      for (const c of (p.profissionais as string[]) ?? []) {
        const prof = ctx.prof.get(c)
        if (!prof) return { erro: `Profissional ${c} não encontrado.` }
        if (!profs.some((x) => x.id === prof.id)) profs.push(prof)
      }
      return {
        acao: { nome, preco, duracao, intervalo, descricao: typeof p.descricao === 'string' && p.descricao.trim() ? p.descricao.trim() : null, profissionais: profs.map((x) => x.id) },
        linhas: [
          `${nome}: ${fmtReais(preco)}, ${duracao} min${intervalo ? `, intervalo de ${intervalo} min depois` : ''}`,
          `Quem faz: ${profs.map((x) => x.nome).join(', ') || 'ninguém ainda'}`,
        ],
      }
    },
  },
  {
    tipo: 'alterar_servico',
    titulo: 'Serviços → alterar serviço',
    descricao: 'Mudar um serviço do catálogo (código S): nome, preço, duração (5 a 720 min), intervalo depois (0 a 120 min), descrição ou ativo (falso = sai do site, o histórico fica). Nulo = não muda. Para mudar o preço só de um profissional, use servicos_do_profissional.',
    perfis: ['dono'],
    parametros: { servico: texto, nome: textoOuNulo, preco: numeroOuNulo, duracao: inteiroOuNulo, intervalo: inteiroOuNulo, descricao: textoOuNulo, ativo: simNaoOuNulo },
    grava: ['catalogo_servicos:update'],
    validar: (p, ctx) => {
      const s = ctx.serv.get(String(p.servico))
      if (!s) return { erro: `Serviço ${String(p.servico)} não encontrado.` }
      const nome = p.nome == null ? null : nomeOk(p.nome, 80)
      const preco = p.preco == null ? null : numeroEntre(p.preco, 0, 100000)
      const duracao = p.duracao == null ? null : inteiroEntre(p.duracao, 5, 720)
      const intervalo = p.intervalo == null ? null : inteiroEntre(p.intervalo, 0, 120)
      if ((p.nome != null && !nome) || (p.preco != null && preco === null) || (p.duracao != null && duracao === null) || (p.intervalo != null && intervalo === null)) {
        return { erro: 'Valor fora do permitido: duração de 5 a 720 minutos, intervalo de 0 a 120.' }
      }
      const descricao = typeof p.descricao === 'string' ? p.descricao.trim() : null
      const ativo = typeof p.ativo === 'boolean' ? p.ativo : null
      const linhas = [
        nome && nome !== s.nome ? `Nome: ${s.nome} → ${nome}` : null,
        preco !== null && preco !== Number(s.preco) ? `Preço: ${fmtReais(Number(s.preco))} → ${fmtReais(preco)}` : null,
        duracao !== null && duracao !== s.duracao ? `Duração: ${s.duracao} → ${duracao} min` : null,
        intervalo !== null && intervalo !== s.intervalo ? `Intervalo depois: ${s.intervalo} → ${intervalo} min` : null,
        descricao !== null && descricao !== (s.descricao ?? '') ? `Descrição: ${descricao || '(sem descrição)'}` : null,
        ativo !== null && ativo !== s.ativo ? (ativo ? 'Volta a aparecer no site' : 'Sai do site (o histórico fica)') : null,
      ].filter((l): l is string => !!l)
      if (!linhas.length) return null
      return { acao: { servico: s.id, nome, preco, duracao, intervalo, descricao, ativo }, linhas: [`Serviço ${s.nome}:`, ...linhas] }
    },
  },
  {
    tipo: 'servicos_do_profissional',
    titulo: 'Equipe → profissional → Serviços',
    descricao: 'Para um profissional (código P): quais serviços do catálogo (código S) ele faz ou não faz, e preço/duração próprios dele (diferentes do catálogo). faz nulo = não muda; preco/duracao nulos = não mudam; padrao verdadeiro = volta a usar preço e duração do catálogo. Profissional só altera os próprios.',
    perfis: ['dono', 'profissional'],
    parametros: { profissional: texto, itens: lista(objeto({ servico: texto, faz: simNaoOuNulo, preco: numeroOuNulo, duracao: inteiroOuNulo, padrao: { type: 'boolean' } })) },
    grava: ['services:update', 'services:insert'],
    validar: (p, ctx) => {
      const prof = ctx.prof.get(String(p.profissional))
      if (!prof) return { erro: `Profissional ${String(p.profissional)} não encontrado.` }
      if (!podeNoProfissional(ctx, prof.id)) return { erro: 'Você só pode alterar os seus próprios serviços.' }
      const itens: Record<string, unknown>[] = []
      const linhas: string[] = []
      for (const it of (p.itens as Bruta[]) ?? []) {
        const s = ctx.serv.get(String(it?.servico))
        if (!s) return { erro: `Serviço ${String(it?.servico)} não encontrado.` }
        const v = ctx.r.servicos_profissional.find((x) => x.profissional === prof.id && x.servico === s.id)
        const faz = typeof it.faz === 'boolean' ? it.faz : null
        const padrao = it.padrao === true
        const preco = padrao || it.preco == null ? null : numeroEntre(it.preco, 0, 100000)
        const duracao = padrao || it.duracao == null ? null : inteiroEntre(it.duracao, 5, 720)
        if ((!padrao && it.preco != null && preco === null) || (!padrao && it.duracao != null && duracao === null)) return { erro: 'Preço ou duração fora do permitido (duração de 5 a 720 minutos).' }
        const partes = [
          faz !== null && faz !== (v?.faz ?? false) ? (faz ? 'passa a fazer' : 'deixa de fazer') : null,
          preco !== null ? `preço ${fmtReais(preco)}` : null,
          duracao !== null ? `${duracao} min` : null,
          padrao && (v?.preco != null || v?.duracao != null) ? `volta ao preço e duração do catálogo (${fmtReais(Number(s.preco))}, ${s.duracao} min)` : null,
        ].filter(Boolean)
        if (!partes.length) continue
        itens.push({ servico: s.id, faz, preco, duracao, padrao })
        linhas.push(`${s.nome}: ${partes.join(', ')}`)
      }
      if (!itens.length) return null
      return { acao: { profissional: prof.id, itens }, linhas: [`${prof.nome}:`, ...linhas] }
    },
  },
  {
    tipo: 'horario_atendimento',
    titulo: 'Equipe → profissional → Horários de atendimento',
    descricao: 'Mudar o horário de atendimento de um profissional (código P), só nos dias informados (dia: 0 = domingo … 6 = sábado). atende falso = não atende no dia. manha/tarde = turno {inicio, fim} em HH:MM, ou nulo se não tem o turno. grade = de quantos em quantos minutos saem os horários (5 a 120; nulo = mantém). Profissional só altera o próprio.',
    perfis: ['dono', 'profissional'],
    parametros: { profissional: texto, dias: lista(objeto({ dia: { type: 'integer' }, atende: { type: 'boolean' }, manha: turno, tarde: turno, grade: inteiroOuNulo })) },
    grava: ['barber_schedules:insert', 'barber_schedules:update'],
    validar: (p, ctx) => {
      const prof = ctx.prof.get(String(p.profissional))
      if (!prof) return { erro: `Profissional ${String(p.profissional)} não encontrado.` }
      if (!podeNoProfissional(ctx, prof.id)) return { erro: 'Você só pode alterar o seu próprio horário.' }
      const dias: Record<string, unknown>[] = []
      const linhas: string[] = []
      for (const d of (p.dias as Bruta[]) ?? []) {
        const dia = inteiroEntre(d?.dia, 0, 6)
        if (dia === null) return { erro: 'Dia da semana inválido.' }
        const t = (x: unknown): [string, string] | null | 'erro' => {
          if (x == null) return null
          const o = x as Bruta
          const i = hora(o.inicio), f = hora(o.fim)
          return i && f && i < f ? [i, f] : 'erro'
        }
        const manha = t(d.manha), tarde = t(d.tarde)
        if (manha === 'erro' || tarde === 'erro') return { erro: `Horário inválido em ${DIAS[dia]}: use HH:MM e o fim depois do início.` }
        const atende = d.atende === true
        if (atende && !manha && !tarde) return { erro: `Informe pelo menos um turno em ${DIAS[dia]}.` }
        if (manha && tarde && manha[1] > tarde[0]) return { erro: `Em ${DIAS[dia]}, a manhã termina depois de a tarde começar.` }
        const grade = d.grade == null ? null : inteiroEntre(d.grade, 5, 120)
        if (d.grade != null && grade === null) return { erro: 'Os horários saem de 5 a 120 minutos.' }
        const antes = ctx.r.horarios.find((h) => h.profissional === prof.id && h.dia === dia)
        dias.push({ dia, atende, manha: atende ? manha : null, tarde: atende ? tarde : null, grade })
        linhas.push(`${DIAS[dia]}: ${antes ? fmtDia(antes) : 'sem horário'} → ${fmtDia({ atende, manha: atende ? manha : null, tarde: atende ? tarde : null, grade: grade ?? antes?.grade })}`)
      }
      if (!dias.length) return null
      return { acao: { profissional: prof.id, dias }, linhas: [`${prof.nome}:`, ...linhas] }
    },
  },
  {
    tipo: 'acesso_agenda',
    titulo: 'Equipe → profissional → Acesso à agenda',
    descricao: 'Mudar o que um profissional (código P) vê no painel: propria (só a própria agenda), ver_equipe (vê a da equipe) ou gerenciar_equipe (marca e muda na agenda de todos). Só para quem tem acesso ao painel e não é o dono.',
    perfis: ['dono'],
    parametros: { profissional: texto, acesso: { type: 'string', enum: ['propria', 'ver_equipe', 'gerenciar_equipe'] } },
    grava: ['business_staff:update'],
    validar: (p, ctx) => {
      const prof = ctx.prof.get(String(p.profissional))
      if (!prof) return { erro: `Profissional ${String(p.profissional)} não encontrado.` }
      if (prof.dono) return { erro: 'O dono sempre tem acesso a tudo.' }
      if (!prof.tem_acesso) return { erro: `${prof.nome} ainda não tem acesso ao painel: cadastre o e-mail dele em Equipe.` }
      const acesso = p.acesso as Acesso
      if (!NOME_ACESSO[acesso] || acesso === prof.acesso) return null
      return { acao: { profissional: prof.id, acesso }, linhas: [`${prof.nome}: ${NOME_ACESSO[prof.acesso ?? 'propria']} → ${NOME_ACESSO[acesso]}`] }
    },
  },
  {
    tipo: 'ativar_profissional',
    titulo: 'Equipe → pausar ou reativar profissional',
    descricao: 'Pausar (ativo falso: sai do site e não recebe agendamentos novos; os já marcados ficam) ou reativar um profissional (código P).',
    perfis: ['dono'],
    parametros: { profissional: texto, ativo: { type: 'boolean' } },
    grava: ['barbers:update'],
    validar: (p, ctx) => {
      const prof = ctx.prof.get(String(p.profissional))
      if (!prof) return { erro: `Profissional ${String(p.profissional)} não encontrado.` }
      if (typeof p.ativo !== 'boolean' || p.ativo === prof.ativo) return null
      return { acao: { profissional: prof.id, ativo: p.ativo }, linhas: [p.ativo ? `${prof.nome} volta ao site` : `${prof.nome} sai do site (os horários já marcados continuam)`] }
    },
  },
  {
    tipo: 'renomear_profissional',
    titulo: 'Equipe → profissional → nome',
    descricao: 'Mudar o nome de um profissional (código P), como aparece no site e na agenda.',
    perfis: ['dono'],
    parametros: { profissional: texto, nome: texto },
    grava: ['barbers:update'],
    validar: (p, ctx) => {
      const prof = ctx.prof.get(String(p.profissional))
      if (!prof) return { erro: `Profissional ${String(p.profissional)} não encontrado.` }
      const nome = nomeOk(p.nome)
      if (!nome) return { erro: 'Informe o nome (até 60 letras).' }
      if (nome === prof.nome) return null
      return { acao: { profissional: prof.id, nome }, linhas: [`${prof.nome} → ${nome}`] }
    },
  },
  {
    tipo: 'adicionar_profissional',
    titulo: 'Equipe → Adicionar profissional',
    descricao: 'Cadastrar um novo profissional: nome, e-mail para ele entrar no painel (nulo = sem acesso por enquanto) e, opcionalmente, copiar serviços e horários de outro profissional (código P em copiar_de). O plano pode limitar o número de profissionais.',
    perfis: ['dono'],
    parametros: { nome: texto, email: textoOuNulo, copiar_de: textoOuNulo },
    grava: ['rpc:add_professional'],
    validar: (p, ctx) => {
      const nome = nomeOk(p.nome)
      if (!nome) return { erro: 'Informe o nome do profissional.' }
      const email = p.email == null ? null : emailOk(p.email)
      if (p.email != null && !email) return { erro: 'E-mail inválido.' }
      const base = p.copiar_de == null ? null : ctx.prof.get(String(p.copiar_de))
      if (p.copiar_de != null && !base) return { erro: `Profissional ${String(p.copiar_de)} não encontrado.` }
      return {
        acao: { nome, email, copiar_de: base?.id ?? null },
        linhas: [`Novo profissional: ${nome}`, email ? `Entra no painel com ${email}` : 'Sem acesso ao painel por enquanto', base ? `Serviços e horários copiados de ${base.nome}` : null].filter((l): l is string => !!l),
      }
    },
  },
  {
    tipo: 'adicionar_acesso',
    titulo: 'Equipe → Recepção e outros acessos',
    descricao: 'Dar acesso ao painel para quem não atende (recepção, gerente): nome, e-mail e acesso ver_equipe (só vê a agenda da equipe) ou gerenciar_equipe (marca e muda). Não aparece no site.',
    perfis: ['dono'],
    parametros: { nome: texto, email: texto, acesso: { type: 'string', enum: ['ver_equipe', 'gerenciar_equipe'] } },
    grava: ['rpc:adicionar_acesso_painel'],
    validar: (p) => {
      const nome = nomeOk(p.nome)
      const email = emailOk(p.email)
      const acesso = p.acesso as Acesso
      if (!nome || !email || (acesso !== 'ver_equipe' && acesso !== 'gerenciar_equipe')) return { erro: 'Informe nome, e-mail e o tipo de acesso.' }
      return { acao: { nome, email, acesso }, linhas: [`${nome} (${email})`, `Acesso: ${NOME_ACESSO[acesso]}`] }
    },
  },
  {
    tipo: 'alterar_acesso',
    titulo: 'Equipe → Recepção e outros acessos',
    descricao: 'Mudar o acesso de alguém da recepção ou outro acesso (código A) entre ver_equipe e gerenciar_equipe.',
    perfis: ['dono'],
    parametros: { acesso_id: texto, acesso: { type: 'string', enum: ['ver_equipe', 'gerenciar_equipe'] } },
    grava: ['business_staff:update'],
    validar: (p, ctx) => {
      const a = ctx.aces.get(String(p.acesso_id))
      if (!a) return { erro: `Acesso ${String(p.acesso_id)} não encontrado.` }
      const acesso = p.acesso as Acesso
      if ((acesso !== 'ver_equipe' && acesso !== 'gerenciar_equipe') || acesso === a.acesso) return null
      return { acao: { acesso_id: a.id, acesso }, linhas: [`${a.nome ?? a.email}: ${NOME_ACESSO[a.acesso]} → ${NOME_ACESSO[acesso]}`] }
    },
  },
  {
    tipo: 'criar_ausencia',
    titulo: 'Ausências',
    descricao: 'Lançar ausência (folga, férias, compromisso) para um ou mais profissionais (códigos P): data_inicio e data_fim (AAAA-MM-DD; fim nulo = um dia só; até 90 dias), dia inteiro ou das inicio às fim (HH:MM), motivo opcional. Nesse período o site não oferece horários. Profissional lança só a própria, a não ser que gerencie a agenda da equipe.',
    perfis: ['dono', 'profissional', 'recepcao'],
    parametros: { profissionais: lista(texto), data_inicio: texto, data_fim: textoOuNulo, dia_inteiro: { type: 'boolean' }, inicio: textoOuNulo, fim: textoOuNulo, motivo: textoOuNulo },
    grava: ['blocked_slots:insert'],
    validar: (p, ctx) => {
      const ini = data(p.data_inicio)
      const fim = p.data_fim == null ? ini : data(p.data_fim)
      if (!ini || !fim || fim < ini) return { erro: 'Datas inválidas.' }
      if ((Date.parse(fim) - Date.parse(ini)) / 86400000 > 90) return { erro: 'A ausência pode ter até 90 dias.' }
      if (ini < ctx.hoje) return { erro: 'A ausência precisa começar hoje ou depois.' }
      const dia = p.dia_inteiro === true
      const hi = dia ? null : hora(p.inicio), hf = dia ? null : hora(p.fim)
      if (!dia && (!hi || !hf || hf <= hi)) return { erro: 'Informe o horário de início e fim (o fim depois do início), ou dia inteiro.' }
      const profs: { id: string; nome: string }[] = []
      for (const c of (p.profissionais as string[]) ?? []) {
        const prof = ctx.prof.get(c)
        if (!prof) return { erro: `Profissional ${c} não encontrado.` }
        if (!podeNoProfissional(ctx, prof.id, true)) return { erro: `Você não pode lançar ausência para ${prof.nome}.` }
        if (!profs.some((x) => x.id === prof.id)) profs.push(prof)
      }
      if (!profs.length) return { erro: 'Diga para quem é a ausência.' }
      const motivo = typeof p.motivo === 'string' && p.motivo.trim() ? p.motivo.trim().slice(0, 60) : null
      return {
        acao: { profissionais: profs.map((x) => x.id), data_inicio: ini, data_fim: fim, dia_inteiro: dia, inicio: hi, fim: hf, motivo },
        linhas: [
          `Quem: ${profs.map((x) => x.nome).join(', ')}`,
          `Quando: ${ini === fim ? fmtData(ini) : `${fmtData(ini)} a ${fmtData(fim)}`}, ${dia ? 'dia inteiro' : `das ${hi} às ${hf}`}`,
          motivo ? `Motivo: ${motivo}` : null,
        ].filter((l): l is string => !!l),
      }
    },
  },
  {
    tipo: 'meus_avisos',
    titulo: 'Agenda → Avisos → Configurar',
    descricao: 'Mudar os avisos no celular de QUEM PERGUNTA (vale para todos os aparelhos dela; não muda os de outra pessoa): escopo "meus" (só os agendamentos dela) ou "equipe" (de todos; só para quem vê a agenda da equipe), nulo = não muda; eventos = lista completa dos avisos que quer receber, entre "novo", "cancelado" e "remarcado" (nulo = não muda). Os avisos precisam estar ligados no aparelho, no sino da Agenda.',
    perfis: ['dono', 'profissional', 'recepcao'],
    parametros: { escopo: { type: ['string', 'null'], enum: ['meus', 'equipe', null] }, eventos: { anyOf: [{ type: 'null' }, lista({ type: 'string', enum: ['novo', 'cancelado', 'remarcado'] })] } },
    grava: ['rpc:salvar_avisos'],
    validar: (p, ctx) => {
      const av = ctx.r.meus_avisos
      if (!av) return { erro: 'Só quem faz parte da equipe deste negócio configura os avisos.' }
      if (p.escopo != null && p.escopo !== 'meus' && p.escopo !== 'equipe') return { erro: 'De quem: só os meus ou toda a equipe.' }
      if (p.escopo === 'equipe' && !av.pode_equipe) return { erro: 'Com acesso só à própria agenda, você recebe apenas os avisos dos seus agendamentos.' }
      const validos: EventoAviso[] = ['novo', 'cancelado', 'remarcado']
      if (p.eventos != null && (!Array.isArray(p.eventos) || p.eventos.some((e) => !validos.includes(e as EventoAviso)))) {
        return { erro: 'Os avisos possíveis são: novo agendamento, cancelamento e remarcação.' }
      }
      const equipe = p.escopo == null ? av.equipe : p.escopo === 'equipe'
      const eventos = p.eventos == null ? av.eventos : validos.filter((e) => (p.eventos as string[]).includes(e))
      const linhas = [
        equipe !== av.equipe ? `De quem: ${fmtDeQuem(av, av.equipe)} → ${fmtDeQuem(av, equipe)}` : null,
        fmtEventos(eventos) !== fmtEventos(av.eventos) ? `Quais: ${fmtEventos(av.eventos)} → ${fmtEventos(eventos)}` : null,
      ].filter((l): l is string => !!l)
      if (!linhas.length) return null
      return { acao: { escopo: av.pode_equipe ? (equipe ? 'equipe' : 'meus') : null, eventos }, linhas }
    },
  },
]

/**
 * Configurações e operações do painel que o assistente NÃO faz, com o motivo (ele explica onde fazer).
 * `grava`: o que essas telas gravam ("tabela:operação", "tabela" ou "rpc:nome"), para a trava de cobertura.
 */
export const FORA_DO_ASSISTENTE: { oQue: string; motivo: string; grava?: string[] }[] = [
  { oQue: 'tema do site (claro ou escuro), logo, ícone do app e capa do site', motivo: 'é escolha visual ou envio de arquivo: precisa ver as opções na tela **Meu site**' },
  { oQue: 'foto do profissional', motivo: 'é envio de arquivo, em **Equipe**' },
  { oQue: 'excluir serviço, remover profissional ou remover acesso ao painel', motivo: 'não tem volta: faça pela tela, que pede confirmação. Para tirar do site sem perder o histórico, o assistente pode desativar o serviço ou pausar o profissional', grava: ['catalogo_servicos:delete', 'business_staff:delete', 'rpc:remove_professional', 'rpc:remover_acesso_painel'] },
  { oQue: 'cadastrar ou trocar o e-mail de acesso de um profissional', motivo: 'muda quem entra no painel: faça em **Equipe**, na página da pessoa', grava: ['business_staff:insert'] },
  { oQue: 'apagar ausência', motivo: 'faça em **Ausências**, onde dá para ver qual apagar', grava: ['blocked_slots:delete'] },
  { oQue: 'marcar, remarcar ou cancelar horário de cliente, marcar falta', motivo: 'é atendimento, não configuração: faça na **Agenda**', grava: ['appointments'] },
  { oQue: 'observação sobre cliente', motivo: 'faça em **Clientes**', grava: ['rpc:salvar_observacao_cliente'] },
  { oQue: 'avisos no celular', motivo: 'depende do aparelho: ative no próprio celular, no sino do painel', grava: ['push_inscricoes'] },
]

export const acoesDoPerfil = (perfil: Perfil) => ACOES.filter((a) => a.perfis.includes(perfil))

/** Esquema da resposta da IA: texto, fontes e a lista de ações (vazia = nenhuma) */
export function esquemaDaResposta(perfil: Perfil): Esquema {
  const opcoes = acoesDoPerfil(perfil).map((a) => objeto({ tipo: { type: 'string', enum: [a.tipo] }, ...a.parametros }))
  return objeto({
    resposta: texto,
    fontes: lista(texto),
    acoes: lista({ anyOf: opcoes }),
  })
}

/** Instruções sobre o que o assistente pode fazer, com as configurações atuais */
export function instrucoesDeAcoes(ctx: Contexto): string {
  const acoes = acoesDoPerfil(ctx.quem.perfil)
  const fora = FORA_DO_ASSISTENTE.map((f) => `- ${f.oQue}: ${f.motivo.replace(/\*\*/g, '')}`).join('\n')
  if (!acoes.length) return `\nVocê não faz alterações para esse perfil: só explique. Deixe "acoes" vazia.\n\nConfigurações atuais do negócio:\n${textoDoContexto(ctx)}`
  return `
Ações: além de explicar, você pode fazer por essa pessoa as mudanças abaixo. Elas só valem depois que ela tocar em **Confirmar** no cartão que aparece embaixo da sua resposta.
${acoes.map((a) => `- ${a.tipo}: ${a.descricao}`).join('\n')}

O que você NÃO faz (explique onde fazer):
${fora}

Como agir:
- Se ela perguntar se dá para fazer algo que está nas ações, responda em uma frase curta e termine perguntando direto só o que falta para você fazer, sem explicar como funciona a confirmação. Ex.: "Dá sim. Para quem são as férias e qual o período? Já deixo pronto aqui para você confirmar." Nunca algo como "se você me passar X e Y, eu mostro aqui e com um clique você faz".
- Ofereça fazer por ela antes do passo a passo; o passo a passo pela tela só se ela pedir ou se a ação não estiver na lista.
- Preencha "acoes" só quando ela já disse claramente o que quer (nesta mensagem ou nas anteriores). Se algo estiver ambíguo (nome que não está na lista, valor faltando, qual dia), pergunte e deixe "acoes" vazia.
- Use os códigos das listas abaixo (P1, S1, A1) para profissionais, serviços e acessos. "Todos"/"a equipe" = todos os profissionais. Datas em AAAA-MM-DD, horas em HH:MM.
- Pode pôr mais de uma ação de uma vez, se ela pediu mais de uma coisa.
- Com "acoes" preenchida, a resposta é uma frase curta com a mudança e "Confira e toque em **Confirmar**." Nunca diga que já fez.

Configurações atuais do negócio:
${textoDoContexto(ctx)}`
}

/** Confere as ações propostas pela IA; devolve o que vai para o banco, o cartão de confirmação e os problemas */
export function validarAcoes(brutas: unknown, ctx: Contexto): { acoes: Record<string, unknown>[]; cartoes: { titulo: string; linhas: string[] }[]; problemas: string[] } {
  const acoes: Record<string, unknown>[] = []
  const cartoes: { titulo: string; linhas: string[] }[] = []
  const problemas: string[] = []
  for (const b of Array.isArray(brutas) ? (brutas as Bruta[]).slice(0, 6) : []) {
    const def = acoesDoPerfil(ctx.quem.perfil).find((a) => a.tipo === b?.tipo)
    if (!def) continue
    const r = def.validar(b, ctx)
    if (!r) continue
    if ('erro' in r) { problemas.push(r.erro); continue }
    acoes.push({ tipo: def.tipo, ...r.acao })
    cartoes.push({ titulo: def.titulo, linhas: r.linhas })
  }
  return { acoes, cartoes, problemas }
}
