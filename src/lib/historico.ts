/**
 * Histórico das alterações de configuração (painel → Gerencial → Histórico).
 * O banco registra (trigger private.registrar_historico, leitura por historico_config); aqui ficam os textos:
 * nome de cada campo, formato de cada valor e o agrupamento de várias linhas numa ação só.
 */

export type AreaHistorico = 'site' | 'regras' | 'servicos' | 'equipe' | 'horarios' | 'comissao' | 'ausencias'
export type AcaoHistorico = 'criou' | 'alterou' | 'removeu'

export interface MudancaConfig {
  id: number
  quando: string
  grupo: number
  area: AreaHistorico
  tabela: string
  registro_id: string
  acao: AcaoHistorico
  barber_id: string | null
  alvo: string | null
  antes: Record<string, unknown> | null
  depois: Record<string, unknown> | null
  quem_nome: string
  origem: 'painel' | 'assistente'
}

export const AREAS_HISTORICO: { id: AreaHistorico; nome: string }[] = [
  { id: 'site', nome: 'Meu site' },
  { id: 'regras', nome: 'Regras de agendamento' },
  { id: 'servicos', nome: 'Serviços' },
  { id: 'equipe', nome: 'Equipe' },
  { id: 'horarios', nome: 'Horários' },
  { id: 'comissao', nome: 'Comissão' },
  { id: 'ausencias', nome: 'Ausências' },
]
export const ehAreaHistorico = (v: string | null): v is AreaHistorico => AREAS_HISTORICO.some((a) => a.id === v)

/** Nome de cada campo, por tabela */
const CAMPOS: Record<string, Record<string, string>> = {
  businesses: {
    name: 'Nome do negócio', tagline: 'Frase de destaque', description: 'Descrição', logo_url: 'Logo', logo_variant: 'Modelo da logo',
    icone_url: 'Ícone do app', background_url: 'Imagem de capa', theme: 'Tema', primary_color: 'Cor principal',
    accent_color: 'Cor de destaque', staff_label: 'Como chama quem atende', staff_label_plural: 'Como chama a equipe',
    address: 'Endereço', neighborhood: 'Bairro', city: 'Cidade', phone: 'Telefone', whatsapp: 'WhatsApp',
    instagram: 'Instagram', maps_url: 'Link do mapa',
    antecedencia_minutos: 'Antecedência mínima', janela_dias: 'Agenda aberta até', cancelar_ate_horas: 'Cliente cancela até',
    booking_guest: 'Agendar sem conta', booking_account: 'Agendar com conta',
  },
  catalogo_servicos: {
    name: 'Nome', description: 'Descrição', price: 'Preço', duration_minutes: 'Duração', intervalo_minutos: 'Intervalo depois',
    active: 'No site',
  },
  services: {
    oferece: 'Faz este serviço', preco_proprio: 'Preço próprio', price: 'Preço', duracao_propria: 'Duração própria',
    duration_minutes: 'Duração',
  },
  barber_schedules: {
    active: 'Atende no dia', morning_active: 'Manhã', morning_start: 'Manhã começa', morning_end: 'Manhã termina',
    afternoon_active: 'Tarde', afternoon_start: 'Tarde começa', afternoon_end: 'Tarde termina',
    slot_duration_minutes: 'Horários de quanto em quanto',
  },
  barbers: { name: 'Nome', avatar_url: 'Foto', active: 'Situação' },
  business_staff: { nome: 'Nome', email: 'E-mail de acesso', role: 'Papel', agenda_access: 'Acesso à agenda' },
  comissoes: { percentual: 'Comissão' },
  blocked_slots: { date: 'Data', all_day: 'Dia inteiro', start_time: 'Das', end_time: 'Às', reason: 'Motivo' },
}

/** Verbo e objeto de cada tipo de mudança ("Alterou o serviço") */
const FRASES: Record<string, { objeto: string; criou: string; alterou: string; removeu: string }> = {
  site: { objeto: 'as informações do site', criou: 'Criou', alterou: 'Alterou', removeu: 'Removeu' },
  regras: { objeto: 'as regras de agendamento', criou: 'Criou', alterou: 'Alterou', removeu: 'Removeu' },
  catalogo_servicos: { objeto: 'o serviço', criou: 'Criou', alterou: 'Alterou', removeu: 'Excluiu' },
  services: { objeto: 'o serviço do profissional', criou: 'Incluiu', alterou: 'Alterou', removeu: 'Tirou' },
  barber_schedules: { objeto: 'o horário', criou: 'Criou', alterou: 'Alterou', removeu: 'Removeu' },
  barbers: { objeto: 'o profissional', criou: 'Cadastrou', alterou: 'Alterou', removeu: 'Removeu' },
  business_staff: { objeto: 'o acesso ao painel', criou: 'Deu', alterou: 'Alterou', removeu: 'Removeu' },
  comissoes: { objeto: 'a comissão', criou: 'Definiu', alterou: 'Alterou', removeu: 'Tirou' },
  blocked_slots: { objeto: 'a ausência', criou: 'Lançou', alterou: 'Alterou', removeu: 'Apagou' },
}

const IMAGENS = new Set(['logo_url', 'icone_url', 'background_url', 'avatar_url'])
const MINUTOS = new Set(['duration_minutes', 'intervalo_minutos', 'slot_duration_minutes', 'antecedencia_minutos'])
const BOOLEANOS: Record<string, [string, string]> = {
  booking_guest: ['ligado', 'desligado'],
  booking_account: ['ligado', 'desligado'],
  oferece: ['faz', 'não faz'],
  active: ['sim', 'não'],
  morning_active: ['atende', 'não atende'],
  afternoon_active: ['atende', 'não atende'],
  preco_proprio: ['sim', 'usa o do catálogo'],
  duracao_propria: ['sim', 'usa a do catálogo'],
  all_day: ['sim', 'não'],
}
const ACESSOS: Record<string, string> = {
  propria: 'só a própria agenda', ver_equipe: 'vê a agenda da equipe', gerenciar_equipe: 'gerencia a agenda da equipe',
}

/** Minutos em texto curto: 90 → "1 h 30 min", 1440 → "1 dia" */
export function textoMinutos(min: number): string {
  if (min === 0) return '0 min'
  if (min % 1440 === 0) return `${min / 1440} ${min === 1440 ? 'dia' : 'dias'}`
  const h = Math.floor(min / 60)
  const m = min % 60
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')
}

/** Valor de um campo, do jeito que aparece para quem usa o painel */
export function textoValor(tabela: string, campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return IMAGENS.has(campo) ? 'sem imagem' : 'vazio'
  if (IMAGENS.has(campo)) return 'nova imagem'
  if (typeof valor === 'boolean') {
    if (tabela === 'barbers' && campo === 'active') return valor ? 'ativo' : 'pausado'
    if (tabela === 'catalogo_servicos' && campo === 'active') return valor ? 'aparece' : 'não aparece'
    if (tabela === 'barber_schedules' && campo === 'active') return valor ? 'atende' : 'não atende'
    const [sim, nao] = BOOLEANOS[campo] ?? ['sim', 'não']
    return valor ? sim : nao
  }
  if (campo === 'price') return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor))
  if (MINUTOS.has(campo)) return textoMinutos(Number(valor))
  if (campo === 'janela_dias') return `${valor} ${Number(valor) === 1 ? 'dia' : 'dias'} à frente`
  if (campo === 'cancelar_ate_horas') return Number(valor) === 0 ? 'a hora do atendimento' : `${valor} h antes`
  if (campo === 'percentual') return `${String(valor).replace('.', ',')}%`
  if (campo === 'theme') return valor === 'light' ? 'claro' : 'escuro'
  if (campo === 'agenda_access') return ACESSOS[String(valor)] ?? String(valor)
  if (campo === 'role') return valor === 'owner' ? 'dono' : 'equipe'
  if (campo === 'date') return String(valor).split('-').reverse().join('/')
  const s = String(valor)
  if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s.slice(0, 5)
  return s.length > 80 ? `${s.slice(0, 77)}…` : s
}

export const nomeDoCampo = (tabela: string, campo: string) => CAMPOS[tabela]?.[campo] ?? campo

/** Linhas de detalhe: "Preço: R$ 45,00 → R$ 50,00" (alterou) ou "Preço: R$ 45,00" (criou/removeu) */
export function linhasDaMudanca(m: MudancaConfig): { campo: string; antes?: string; depois?: string; cor?: boolean }[] {
  if (m.tabela === 'blocked_slots') return [{ campo: 'Período', [m.acao === 'removeu' ? 'antes' : 'depois']: textoAusencia(m) }]
  const campos = [...new Set([...Object.keys(m.antes ?? {}), ...Object.keys(m.depois ?? {})])]
  const ordem = Object.keys(CAMPOS[m.tabela] ?? {})
  campos.sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b))
  return campos.map((c) => ({
    campo: nomeDoCampo(m.tabela, c),
    antes: m.antes && c in m.antes ? textoValor(m.tabela, c, m.antes[c]) : undefined,
    depois: m.depois && c in m.depois ? textoValor(m.tabela, c, m.depois[c]) : undefined,
    cor: c === 'primary_color' || c === 'accent_color',
  }))
}

/** "20/01/2027 · dia inteiro · Férias" */
function textoAusencia(m: MudancaConfig): string {
  const r = (m.depois ?? m.antes ?? {}) as Record<string, unknown>
  const quando = r.all_day ? 'dia inteiro' : `das ${textoValor('', 'start_time', r.start_time)} às ${textoValor('', 'end_time', r.end_time)}`
  return [textoValor('', 'date', r.date), quando, r.reason ? String(r.reason) : ''].filter(Boolean).join(' · ')
}

const chaveFrase = (m: MudancaConfig) => (m.tabela === 'businesses' ? m.area : m.tabela)

/** "Alterou o serviço: Corte" */
export function tituloDaMudanca(m: MudancaConfig): string {
  const f = FRASES[chaveFrase(m)]
  if (!f) return 'Alterou uma configuração'
  return `${f[m.acao]} ${f.objeto}${m.alvo ? `: ${m.alvo}` : ''}`
}

/** Uma ação na tela, que pode ter gravado várias linhas (ex.: horários da semana, ausência de vários dias) */
export interface GrupoHistorico {
  chave: string
  quando: string
  quem_nome: string
  origem: 'painel' | 'assistente'
  area: AreaHistorico
  titulo: string
  mudancas: MudancaConfig[]
}

/** Lista em ordem do mais recente: une a mesma transação e, da mesma pessoa, o mesmo tipo de mudança em até 2 minutos */
export function agruparHistorico(lista: MudancaConfig[]): GrupoHistorico[] {
  const grupos: GrupoHistorico[] = []
  for (const m of lista) {
    const g = grupos[grupos.length - 1]
    const ult = g?.mudancas[g.mudancas.length - 1]
    const junta = ult && (ult.grupo === m.grupo || (
      ult.quem_nome === m.quem_nome && ult.tabela === m.tabela && ult.acao === m.acao && ult.area === m.area &&
      Math.abs(new Date(ult.quando).getTime() - new Date(m.quando).getTime()) <= 120_000))
    if (junta) g.mudancas.push(m)
    else grupos.push({ chave: String(m.id), quando: m.quando, quem_nome: m.quem_nome, origem: m.origem, area: m.area, titulo: '', mudancas: [m] })
  }
  for (const g of grupos) {
    g.mudancas.reverse() // dentro da ação, na ordem em que aconteceu
    g.titulo = tituloDoGrupo(g.mudancas)
    if (g.mudancas.some((m) => m.origem === 'assistente')) g.origem = 'assistente'
  }
  return grupos
}

function tituloDoGrupo(ms: MudancaConfig[]): string {
  if (ms.length === 1) return tituloDaMudanca(ms[0])
  const iguais = ms.every((m) => chaveFrase(m) === chaveFrase(ms[0]) && m.acao === ms[0].acao)
  if (!iguais) return `${tituloDaMudanca(ms[0])} e mais ${ms.length - 1} ${ms.length === 2 ? 'mudança' : 'mudanças'}`
  const f = FRASES[chaveFrase(ms[0])]
  const base = `${f[ms[0].acao]} ${f.objeto}`
  if (ms[0].tabela === 'blocked_slots') {
    const nomes = [...new Set(ms.map((m) => m.alvo).filter(Boolean))]
    const dias = new Set(ms.map((m) => String((m.depois ?? m.antes ?? {}).date))).size
    return `${base}: ${juntarNomes(nomes as string[])} · ${dias} ${dias === 1 ? 'dia' : 'dias'}`
  }
  if (ms[0].tabela === 'barber_schedules') {
    // "Bruno · terça", "Bruno · quarta" → "Bruno (terça, quarta)"
    const por = new Map<string, string[]>()
    for (const m of ms) {
      const [nome, dia] = (m.alvo ?? '').split(' · ')
      por.set(nome, [...(por.get(nome) ?? []), dia].filter(Boolean))
    }
    return `${base}: ${juntarNomes([...por].map(([n, d]) => (d.length ? `${n} (${d.join(', ')})` : n)))}`
  }
  const nomes = [...new Set(ms.map((m) => m.alvo).filter(Boolean))] as string[]
  return nomes.length ? `${base}: ${juntarNomes(nomes)}` : base
}

function juntarNomes(nomes: string[]): string {
  if (nomes.length <= 3) return nomes.join(', ')
  return `${nomes.slice(0, 3).join(', ')} e mais ${nomes.length - 3}`
}
