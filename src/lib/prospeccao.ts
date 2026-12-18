/** Funil de prospecção do meunegocio.vip (painel /prospeccao). */

import { PLANOS, SITE_URL } from '@/lib/plans'

export type Fase =
  | 'novo'
  | 'demo_criada'
  | 'mensagem_enviada'
  | 'respondeu'
  | 'reuniao'
  | 'negociando'
  | 'cliente'
  | 'perdido'

/** Em ordem de avanço. A reunião é opcional: qualquer fase pode ser escolhida diretamente. */
export const FASES: { id: Fase; label: string; cor: string; fundo: string }[] = [
  { id: 'novo', label: 'Novo', cor: '#57534e', fundo: '#f0eeeb' },
  { id: 'demo_criada', label: 'Demo criada', cor: '#0369a1', fundo: '#e3f1fb' },
  { id: 'mensagem_enviada', label: 'Mensagem enviada', cor: '#4338ca', fundo: '#e8e9fd' },
  { id: 'respondeu', label: 'Respondeu', cor: '#7e22ce', fundo: '#f3e8fd' },
  { id: 'reuniao', label: 'Reunião', cor: '#b45309', fundo: '#fdf1dc' },
  { id: 'negociando', label: 'Negociando', cor: '#c2410c', fundo: '#fde9dc' },
  { id: 'cliente', label: 'Cliente', cor: '#047857', fundo: '#dcf5ea' },
  { id: 'perdido', label: 'Perdido', cor: '#9f1239', fundo: '#fbe4e8' },
]

export const FASE = Object.fromEntries(FASES.map((f) => [f.id, f])) as Record<Fase, (typeof FASES)[number]>

/** Fases em que ainda há conversa em andamento. */
export const EM_ANDAMENTO: Fase[] = ['demo_criada', 'mensagem_enviada', 'respondeu', 'reuniao', 'negociando']
export const ENCERRADAS: Fase[] = ['cliente', 'perdido']

export const MOTIVOS_PERDA = [
  'Não respondeu',
  'Sem interesse',
  'Achou caro',
  'Já usa outro sistema',
  'Prefere só o WhatsApp',
  'Fechou o negócio',
]

export const RAMOS: Record<string, string> = {
  barbearia: 'Barbearia',
  salao: 'Salão',
  manicure: 'Manicure',
  sobrancelha: 'Sobrancelha',
  estetica: 'Estética',
}

export interface Prospect {
  id: string
  name: string
  category: string
  rating: number | null
  reviews: number | null
  website_kind: string | null
  phone: string | null
  address: string | null
  maps_url: string | null
  google_place_id: string | null
  status: Fase
  demo_slug: string | null
  notes: string | null
  contacted_at: string | null
  next_action_at: string | null
  lost_reason: string | null
  plan_staff: number | null
  status_changed_at: string
  /** Quando foi tirado da prospecção (botão Excluir); nulo = na lista. */
  excluido_em: string | null
  /** Quando foi marcado "Ver depois" (Sua vez → Ver depois); nulo = na fila principal. */
  ver_depois_em: string | null
  /** Imagens da demo sendo geradas no servidor: 'logo' → 'icones' → nulo (pronto) ou 'erro' (imagens_erro). */
  /** 'fila' (Gerar demo pedido, esperando a vez) → 'criando' → 'logo' → 'icones' → nulo; 'erro' com o motivo em imagens_erro. */
  imagens_estado: 'fila' | 'criando' | 'logo' | 'icones' | 'erro' | null
  imagens_erro: string | null
  imagens_desde: string | null
  /** Robô não manda mensagem (demo aguardando revisão, ou pausado à mão). */
  robo_pausado: boolean
  /** Conversa do WhatsApp com o negócio ('sem_whatsapp' = número sem WhatsApp); nulo = nenhuma mensagem ainda. */
  whatsapp_jid: string | null
  /** Conferência do robô no próprio WhatsApp: tem / nao_tem / sem_numero; nulo = falta conferir. */
  whatsapp_conferido: 'tem' | 'nao_tem' | 'sem_numero' | null
  /** Número (só dígitos) que tem WhatsApp: o da ficha ou o do Google. */
  whatsapp_numero: string | null
  /** WhatsApp anotado na ficha (Instagram), quando há. */
  whatsapp_ficha: string | null
  /** Quando a ficha da demo foi conferida (Instagram); nulo = sem ficha pronta. */
  ficha_pronta: string | null
  /** Pedido de ficha na fila da skill revisar-prospect; nulo = sem pedido. */
  ficha_pedida_em: string | null
  /** Nome de quem atende a conversa, quando já se sabe. */
  contato_nome: string | null
  /** Profissionais da ficha da demo (o dono marcado). */
  profissionais: { nome: string; dono: boolean }[] | null
  /** Demonstração criada (nome limpo do negócio); custom_domain = domínio próprio já funcionando. */
  business?: {
    id: string
    name: string
    status: string
    custom_domain: string | null
    logo_options?: string[] | null
    icone_url?: string | null
  } | null
}

/**
 * Texto do botão "Copiar links" (para colar no WhatsApp): saudação com o nome (contato ou dona da ficha) e os
 * três endereços completos, que o WhatsApp transforma em link sozinho. Com domínio próprio, só a raiz muda
 * (o proxy leva a raiz do domínio ao site; os outros caminhos continuam com o slug). Sem demo, nulo.
 */
export function mensagemDeLinks(p: Pick<Prospect, 'demo_slug' | 'contato_nome' | 'profissionais' | 'business'>, site: string): string | null {
  if (!p.demo_slug) return null
  const dominio = p.business?.custom_domain ? `https://${p.business.custom_domain}` : null
  const base = dominio ?? `${site}/${p.demo_slug}`
  const caminho = dominio ? `${dominio}/${p.demo_slug}` : base
  const nome = p.contato_nome?.trim() || p.profissionais?.find((x) => x.dono)?.nome?.trim()
  return [
    ...(nome ? [`${nome}:`, ''] : []),
    'Página de trabalho e configuração:',
    `${caminho}/admin/agenda`,
    '',
    'Site que o cliente agenda:',
    base,
    '',
    'Como funciona e informações:',
    `${caminho}/como-funciona`,
  ].join('\n')
}

export const PROSPECT_COLUMNS =
  'id, name, category, rating, reviews, website_kind, phone, address, maps_url, google_place_id, status, demo_slug, notes, contacted_at, next_action_at, lost_reason, plan_staff, status_changed_at, excluido_em, ver_depois_em, imagens_estado, imagens_erro, imagens_desde, robo_pausado, whatsapp_jid, whatsapp_conferido, whatsapp_numero, whatsapp_ficha:demo_ficha->>whatsapp, ficha_pronta:demo_ficha->>conferida_em, ficha_pedida_em, contato_nome, profissionais:demo_ficha->profissionais, business:businesses(id, name, status, custom_domain, logo_options, icone_url)'

/**
 * Etapa da demo: sem ficha (botão Pedir ficha) → ficha pedida → pronto para demo (botão Gerar demo) → aguardando
 * revisão (demo criada, robô pausado, nenhuma conversa ainda; Liberar para o robô). Com conversa e robô pausado
 * (o Djonei escreveu pelo celular, áudio, pedido de endereço...) a etapa é "Com você" (Devolver ao robô). A ficha é montada pela skill revisar-prospect, numa
 * sessão do Claude no PC do dono (Google + Instagram). Concorrente não ganha ficha.
 */
export type EtapaDemo = 'sem_ficha' | 'pedida' | 'pronto' | 'revisao' | 'com_voce'

export const ETAPAS: Record<EtapaDemo, { label: string; cor: string; fundo: string }> = {
  sem_ficha: { label: 'Sem ficha', cor: '#57534e', fundo: '#f0eeeb' },
  pedida: { label: 'Ficha pedida', cor: '#1d4ed8', fundo: '#e3ebff' },
  pronto: { label: 'Pronto para demo', cor: '#047857', fundo: '#dcf5ea' },
  revisao: { label: 'Aguardando revisão', cor: '#b45309', fundo: '#fdf1dc' },
  com_voce: { label: 'Com você', cor: '#7c3aed', fundo: '#efe7fd' },
}

export function etapaDemo(
  p: Pick<Prospect, 'status' | 'ficha_pronta' | 'ficha_pedida_em' | 'robo_pausado' | 'demo_slug' | 'website_kind' | 'whatsapp_jid'>
): EtapaDemo | null {
  if (p.status === 'novo' && !p.demo_slug) {
    if (p.ficha_pronta) return 'pronto'
    if (p.website_kind === 'concorrente') return null
    return p.ficha_pedida_em ? 'pedida' : 'sem_ficha'
  }
  if (p.status === 'demo_criada' && p.robo_pausado) {
    return p.whatsapp_jid && p.whatsapp_jid !== 'sem_whatsapp' ? 'com_voce' : 'revisao'
  }
  return null
}

type Contato = Pick<Prospect, 'whatsapp_jid' | 'whatsapp_conferido' | 'whatsapp_numero' | 'whatsapp_ficha' | 'phone'>

const temConversa = (p: Pick<Prospect, 'whatsapp_jid'>) => !!p.whatsapp_jid && p.whatsapp_jid !== 'sem_whatsapp'

/**
 * O robô conferiu no WhatsApp e nenhum número do negócio tem conta (ou não há número): o cartão mostra o selo,
 * o botão de ligar no lugar do WhatsApp, e Gerar demo e Liberar para o robô somem.
 */
export const semWhatsApp = (p: Pick<Prospect, 'whatsapp_jid' | 'whatsapp_conferido'>) =>
  p.whatsapp_jid === 'sem_whatsapp' ||
  (!temConversa(p) && (p.whatsapp_conferido === 'nao_tem' || p.whatsapp_conferido === 'sem_numero'))

export const SELO_SEM_WHATSAPP = { label: 'Sem WhatsApp', cor: '#be123c', fundo: '#ffe4e6' }
export const SELO_SEM_TELEFONE = { label: 'Sem telefone', cor: '#be123c', fundo: '#ffe4e6' }
export const SELO_SEM_IMAGENS = { label: 'Sem imagens', cor: '#be123c', fundo: '#ffe4e6' }

/**
 * Demo sem logo ou sem ícone gravados (a geração falhou no meio): não pode ir para o robô. O banco recusa o
 * Liberar (trigger private.travar_demo_sem_imagens) e o robô pula na 1ª mensagem.
 */
export const semImagens = (p: Pick<Prospect, 'status' | 'business' | 'imagens_estado' | 'imagens_desde'>, agora = Date.now()) =>
  !!p.business && p.business.status === 'demo' && !ENCERRADAS.includes(p.status) && !imagensEmAndamento(p, agora) &&
  (!(p.business.logo_options?.length) || !p.business.icone_url)

/** Etapa das imagens parada há mais que isso = interrompida. */
export const IMAGENS_PARADA_MS = 6 * 60_000

export const SELO_GERANDO_IMAGENS = { label: 'Gerando imagens', cor: '#1d4ed8', fundo: '#dbeafe' }

const ETAPAS_DO_SERVIDOR = ['criando', 'logo', 'icones']

/** O servidor está criando a demo ou gerando as imagens agora (etapa começou há menos de 6 min). */
export const imagensEmAndamento = (p: Pick<Prospect, 'imagens_estado' | 'imagens_desde'>, agora = Date.now()) =>
  ETAPAS_DO_SERVIDOR.includes(p.imagens_estado ?? '') &&
  !!p.imagens_desde && agora - new Date(p.imagens_desde).getTime() < IMAGENS_PARADA_MS

/** Gerar demo pedido: esperando a vez na fila do servidor (fila-demos), que faz uma demo por vez. */
export const demoNaFila = (p: Pick<Prospect, 'imagens_estado'>) => p.imagens_estado === 'fila'

/** Motivo da última falha (erro gravado ou etapa parada), ou nulo. "demo:..." = a demo nem foi criada. */
export function falhaDasImagens(p: Pick<Prospect, 'imagens_estado' | 'imagens_erro' | 'imagens_desde'>, agora = Date.now()) {
  if (p.imagens_estado === 'erro') return p.imagens_erro || 'erro'
  if (ETAPAS_DO_SERVIDOR.includes(p.imagens_estado ?? '') && !imagensEmAndamento(p, agora)) return 'interrompida'
  return null
}

export const seloSemWhatsApp = (p: Pick<Prospect, 'whatsapp_conferido'>) =>
  p.whatsapp_conferido === 'sem_numero' ? SELO_SEM_TELEFONE : SELO_SEM_WHATSAPP

/** Número que aparece no cartão: o que tem WhatsApp; sem conferência, o da ficha; sem WhatsApp, o do Google (para ligar). */
export function numeroDoCartao(p: Contato) {
  if (semWhatsApp(p)) return p.phone ?? p.whatsapp_ficha
  return p.whatsapp_numero ?? p.whatsapp_ficha ?? p.phone
}

/**
 * Ainda não conferido e sem celular conhecido (só fixo): espera a conferência do robô antes de gastar imagens
 * numa demo. Com celular, segue: quase sempre tem WhatsApp, e o robô confere antes da 1ª mensagem.
 */
export const esperandoConferencia = (p: Contato) =>
  p.whatsapp_conferido == null && !telefone(p.whatsapp_ficha ?? p.phone)?.celular

/** Sem WhatsApp e ainda sem conversa: sai da lista principal de Sua vez e fica em Sua vez → Sem WhatsApp. */
export const naListaSemWhatsApp = (p: Prospect) => semWhatsApp(p) && (p.status === 'novo' || p.status === 'demo_criada')

/**
 * Cartão de Sua vez que o Djonei deixou para depois (com ou sem demo): fica só em Sua vez → Ver depois.
 * A marca sai sozinha no banco quando o cartão anda (fase, robô ou conversa: trigger private.limpar_ver_depois).
 */
export const naListaVerDepois = (p: Prospect) => !!p.ver_depois_em && grupoDoProspect(p) === 'suavez' && !naListaSemWhatsApp(p)

/** O robô está tocando a conversa: manda a 1ª mensagem (só celular), os acompanhamentos e as respostas. Reunião fica com o Djonei. */
export function comRobo(p: Pick<Prospect, 'status' | 'robo_pausado' | 'demo_slug'> & Contato) {
  if (p.robo_pausado || !EM_ANDAMENTO.includes(p.status) || p.status === 'reuniao') return false
  const conversa = temConversa(p)
  if (p.status === 'demo_criada') {
    if (!p.demo_slug) return false
    if (conversa) return true
    // 1ª mensagem: o robô escreve só para número conferido (celular ou fixo); sem conferência, para celular
    return !p.whatsapp_jid && (p.whatsapp_conferido === 'tem' || (p.whatsapp_conferido == null && !!telefone(p.whatsapp_ficha ?? p.phone)?.celular))
  }
  return conversa
}

/** Com o robô e a conversa ainda não começou: esperando a 1ª mensagem (contador "na fila" da coluna Com o robô). */
export const naFilaDoRobo = (p: Prospect) => comRobo(p) && !temConversa(p)

/**
 * Grupo da Prospecção (barra lateral): de quem é a vez.
 * - suavez: espera o Djonei (Gerar demo, Liberar para o robô, conversa com ele, fase que o robô não toca);
 * - robo: o robô está conversando;
 * - preparo: sem ficha ainda (a rotina diária da skill revisar-prospect monta as fichas);
 * - encerrados: cliente ou perdido.
 * Excluídos não entram em grupo: aparecem só em Encerrados → Excluídos. Concorrentes (já usam sistema de agendamento)
 * são excluídos pela revisão (skill revisar-prospect); um concorrente não excluído fica fora dos grupos e só aparece em Todos.
 */
export type Grupo = 'suavez' | 'robo' | 'preparo' | 'encerrados'

export function grupoDoProspect(p: Prospect): Grupo | null {
  if (p.excluido_em) return null
  if (ENCERRADAS.includes(p.status)) return 'encerrados'
  const e = etapaDemo(p)
  if (e === 'sem_ficha' || e === 'pedida') return 'preparo'
  if (p.status === 'novo' && e !== 'pronto') return null
  return comRobo(p) ? 'robo' : 'suavez'
}

/**
 * Colunas do kanban (computador) e listas do celular (grupo + subfiltro). Sua vez sem os de Sem WhatsApp e Ver depois;
 * Encerrados = Cliente + Perdido; Excluídos só aparecem na coluna deles; Todos = todos, menos os excluídos.
 * Abriram a demo = quem abriu a demo (`abriu`, das visitas) e ainda está em andamento; o cartão fica também na coluna de origem.
 */
export type Coluna =
  | 'todos'
  | 'suavez'
  | 'sem_whatsapp'
  | 'ver_depois'
  | 'robo'
  | 'preparo'
  | 'abriram'
  | 'encerrados'
  | 'cliente'
  | 'perdido'
  | 'excluidos'

export function naColuna(p: Prospect, c: Coluna, abriu = false): boolean {
  if (c === 'excluidos') return !!p.excluido_em
  if (p.excluido_em) return false
  if (c === 'todos') return true
  if (c === 'abriram') return abriu && !ENCERRADAS.includes(p.status)
  if (c === 'cliente' || c === 'perdido') return p.status === c
  const g = grupoDoProspect(p)
  if (c === 'sem_whatsapp') return g === 'suavez' && naListaSemWhatsApp(p)
  if (c === 'ver_depois') return naListaVerDepois(p)
  if (c === 'suavez') return g === 'suavez' && !naListaSemWhatsApp(p) && !naListaVerDepois(p)
  return g === c
}

/** Ordem dentro de Sua vez: conversa com você, fases sem o robô, demo para revisar, demo para gerar. */
export function urgencia(p: Prospect) {
  const e = etapaDemo(p)
  return e === 'com_voce' ? 0 : e === 'revisao' ? 2 : e === 'pronto' ? 3 : 1
}

/** Nome para exibir: o da demonstração, ou o do Google sem as palavras-chave depois de " - " ou " | ". */
export const nomeCurto = (p: Pick<Prospect, 'name' | 'business'>) =>
  p.business?.name ?? p.name.split(/\s+[-|–]\s+/)[0].trim()

export const planoDoProspect = (p: Pick<Prospect, 'plan_staff'>) =>
  p.plan_staff ? PLANOS.find((x) => x.limite === p.plan_staff) ?? null : null

/** Link do negócio no Google Maps. */
export function linkMaps(p: Pick<Prospect, 'maps_url' | 'google_place_id' | 'name' | 'address'>) {
  if (p.maps_url) return p.maps_url
  const q = encodeURIComponent([p.name, p.address].filter(Boolean).join(', '))
  return `https://www.google.com/maps/search/?api=1&query=${q}${p.google_place_id ? `&query_place_id=${p.google_place_id}` : ''}`
}

/** Telefone em dígitos com DDI. Celular tem 9 dígitos começando por 9 depois do DDD. */
export function telefone(phone: string | null) {
  const d = (phone ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length < 10) return null
  const formatado = `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`
  return { e164: `55${d}`, digitos: d, formatado, celular: d.length === 11 && d[2] === '9' }
}

export function mensagemInicial(p: Prospect) {
  if (!p.demo_slug) return 'Oi, tudo bem?'
  const nota = p.rating ? p.rating.toLocaleString('pt-BR', { minimumFractionDigits: 1 }) : null
  const quem = p.category === 'barbearia' ? 'o barbeiro' : 'a profissional'
  const elogio =
    nota && p.reviews
      ? `Vi no Google que vocês têm nota ${nota} com ${p.reviews} avaliações, das melhores da cidade. `
      : `Vi o trabalho de vocês no Google e gostei muito. `
  return (
    `Oi, tudo bem? Meu nome é Djonei, sou aqui de Brusque mesmo e trabalho com sites e aplicativos. ${elogio}` +
    `Montei uma demonstração de como ficaria um site de agendamento com o nome de vocês, onde o cliente escolhe ${quem} e marca o horário sozinho pelo celular: ` +
    `${SITE_URL.replace(/^https:\/\//, '')}/${p.demo_slug}\n\n` +
    'É só uma demonstração, nada foi publicado em nome de vocês. Quando tiver um tempinho, dá uma olhada e me conta o que achou?'
  )
}

/** Data de hoje (AAAA-MM-DD) no horário de Brasília. */
export const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

export function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function diasEntre(deIso: string, ateIso: string) {
  return Math.round((Date.parse(`${ateIso}T12:00:00Z`) - Date.parse(`${deIso}T12:00:00Z`)) / 86_400_000)
}

export function quandoRetorno(next: string, hoje: string) {
  const n = diasEntre(hoje, next)
  if (n < 0) return { texto: `atrasado ${-n} ${-n === 1 ? 'dia' : 'dias'}`, urgente: true }
  if (n === 0) return { texto: 'hoje', urgente: true }
  if (n === 1) return { texto: 'amanhã', urgente: false }
  const [, m, d] = next.split('-')
  return { texto: `${d}/${m}`, urgente: false }
}

export function haQuanto(ts: string | null) {
  if (!ts) return null
  const min = Math.round((Date.now() - Date.parse(ts)) / 60_000)
  if (min < 60) return 'agora há pouco'
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'ontem' : `há ${d} dias`
}

/** Visitas ao site (demonstração) de um negócio, sem as da casa. */
export interface VisitasNegocio {
  slug: string
  visitas: number
  visitantes: number
  ultima: string
  viu_como_funciona: boolean
  visitas_7d: number
}

/** Visita a uma página da plataforma (página inicial, Quem faz). */
export interface VisitaPlataforma {
  created_at: string
  visitor: string
  path: string
  origin: string | null
  device: 'celular' | 'tablet' | 'computador'
}
