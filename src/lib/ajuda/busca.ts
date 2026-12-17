import { podeVer, type ArtigoAjuda, type Perfil } from './tipos'

/**
 * Busca da Central de Ajuda, toda no navegador (sem servidor e sem custo).
 * Entende sem acento, com erro de digitação, com palavras de outra forma (cancelei/cancelar) e com
 * sinônimos do dia a dia de quem atende (desmarcar = cancelar, folga = ausência, barbeiro = profissional).
 */

export interface ResultadoAjuda {
  tipo: 'pergunta' | 'secao' | 'artigo'
  artigo: ArtigoAjuda
  /** Âncora da seção (pergunta e seção) */
  secao?: string
  titulo: string
  /** Resposta curta (pergunta) ou começo do texto (seção e artigo) */
  texto: string
  pontos: number
}

/** Sem acento, minúsculas, só letras, números e espaço */
export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const PALAVRAS_VAZIAS = new Set(
  ('a o as os um uma uns umas de do da dos das no na nos nas em por pelo pela para pra pro com sem e ou que se ' +
    'como onde quando qual quais quem porque eu meu minha meus minhas seu sua seus suas voce ele ela isso esse essa ' +
    'este esta aqui la ja tem ter posso pode consigo quero queria preciso fazer faco faz ver vejo sobre mais muito ' +
    'ao aos me te lhe nao foi esta estou ta tao so tambem gostaria saber dar da algum alguma alguem coisa')
    .split(' '),
)

/** Expressões de mais de uma palavra viram uma palavra só antes da busca */
const EXPRESSOES: Array<[RegExp, string]> = [
  // "Quem mudou..." é pergunta sobre o histórico das configurações, não sobre como mudar
  [/\bquem (mudou|alterou|mexeu|trocou|apagou|excluiu|tirou|mudaram|alteraram|mexeram)\b.*/g, 'historico alteracoes quem mudou'],
  [/\b(alteracoes|mudancas|modificacoes) (feitas|realizadas)\b|\bo que (mudou|foi alterado|alteraram|mudaram)\b/g, 'historico alteracoes'],
  // Antes de "mudar o horário": horário de atendimento é o expediente da pessoa, não um agendamento
  [/\bhorarios? de (atendimento|trabalho|funcionamento|expediente)\b/g, 'horarios atendimento'],
  [/\bnao (veio|vem|apareceu|compareceu|compareceram|vieram)\b/g, 'falta'],
  [/\b(mudar|trocar|alterar|passar) (o |de )?(horario|dia|data|hora)\b/g, 'remarcar'],
  [/\bparou de vir\b/g, 'sumiu'],
  [/\bdia de folga\b/g, 'folga'],
  [/\bfechar o dia\b/g, 'feriado fechar'],
  [/\bfora do ar\b/g, 'bloqueio'],
]

/** Grupos de sinônimos: qualquer palavra do grupo encontra as outras */
const SINONIMOS: string[][] = [
  ['cancelar', 'desmarcar', 'cancelamento', 'cancelado', 'desistir', 'excluir', 'apagar', 'tirar'],
  ['remarcar', 'reagendar', 'adiar', 'antecipar', 'transferir', 'mudar', 'trocar'],
  ['agendar', 'marcar', 'agendamento', 'horario', 'reservar', 'reserva', 'encaixe', 'encaixar', 'atendimento'],
  ['ausencia', 'folga', 'ferias', 'bloqueio', 'bloquear', 'afastamento', 'atestado', 'consulta', 'medico', 'viagem', 'fechado', 'fechar'],
  ['feriado', 'natal', 'carnaval', 'pascoa'],
  ['profissional', 'barbeiro', 'cabeleireiro', 'cabeleireira', 'manicure', 'funcionario', 'funcionaria', 'colaborador', 'colega', 'equipe'],
  ['cliente', 'fregues', 'freguesa', 'clientela'],
  ['falta', 'faltou', 'faltoso', 'faltosos', 'furo', 'bolo', 'compareceu'],
  ['whatsapp', 'zap', 'wpp', 'mensagem', 'chamar', 'contato', 'contatar'],
  ['aviso', 'avisos', 'notificacao', 'notificacoes', 'alerta', 'sino', 'avisar'],
  ['sumiu', 'sumido', 'sumidos', 'sumiram', 'inativo', 'perdido', 'atrasado', 'atrasados', 'voltar'],
  ['observacao', 'anotacao', 'anotar', 'nota', 'preferencia', 'alergia', 'lembrete'],
  ['historico', 'visitas', 'passado', 'anteriores'],
  ['semana', 'semanal'],
  ['celular', 'telefone', 'iphone', 'android', 'aparelho'],
  ['gastou', 'gasto', 'gastos', 'valor', 'dinheiro', 'preco'],
  ['intervalo', 'pausa', 'limpar', 'limpeza', 'preparar', 'arrumar'],
  ['faturamento', 'faturei', 'faturou', 'faturar', 'ganhei', 'ganhou', 'receita', 'vendas', 'rendeu', 'rende'],
  ['comissao', 'comissoes', 'porcentagem', 'percentual', 'repasse'],
  ['recepcao', 'recepcionista', 'secretaria', 'atendente'],
  ['capa', 'fundo', 'banner'],
  ['logo', 'logomarca', 'logotipo'],
]

const GRUPO_DE = new Map<string, number>()
SINONIMOS.forEach((g, i) => g.forEach((p) => GRUPO_DE.set(p, i)))

export function palavras(s: string): string[] {
  let t = ` ${normalizar(s)} `
  for (const [exp, troca] of EXPRESSOES) t = t.replace(exp, troca)
  return t.split(' ').filter((p) => p.length > 1 && !PALAVRAS_VAZIAS.has(p))
}

function prefixoComum(a: string, b: string): number {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

/** Distância de edição limitada (para erro de digitação) */
function distancia(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const atual = [i]
    let menor = i
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(ant[j] + 1, atual[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      menor = Math.min(menor, atual[j])
    }
    if (menor > max) return max + 1
    ant = atual
  }
  return ant[b.length]
}

/** Quanto uma palavra da busca combina com uma palavra do texto (0 a 1) */
function combina(q: string, d: string): number {
  if (q === d) return 1
  // Palavra começada (busca enquanto digita) ou plural: faltos/faltosos, cliente/clientes
  if (q.length >= 3 && d.startsWith(q)) return 0.9
  const curta = Math.min(q.length, d.length)
  const pc = prefixoComum(q, d)
  // Mesma raiz: marco/marcar, cancelei/cancelar/cancelamento, remarco/remarcar (sem confundir recebo/recepcao)
  if (curta >= 4 && pc >= (curta <= 6 ? Math.max(4, curta - 1) : curta - 2)) return 0.8
  if (pc >= 6) return 0.75
  // Erro de digitação (quem digita errado quase sempre acerta a primeira letra)
  if (q.length >= 5 && q[0] === d[0]) {
    const max = q.length >= 8 ? 2 : 1
    if (distancia(q, d, max) <= max) return 0.7
  }
  return 0
}

interface Campo { palavras: string[]; peso: number }
interface Unidade { resultado: Omit<ResultadoAjuda, 'pontos'>; campos: Campo[]; perfis?: Perfil[]; bonus: number }

function inicioDoTexto(texto: string, max = 160): string {
  const limpo = texto.replace(/\*\*/g, '').replace(/^\s*(>|-|\d+\.)\s*/gm, '').replace(/\s+/g, ' ').trim()
  return limpo.length > max ? `${limpo.slice(0, max).replace(/\s+\S*$/, '')}…` : limpo
}

const cacheUnidades = new WeakMap<ArtigoAjuda[], Unidade[]>()

function unidades(artigos: ArtigoAjuda[]): Unidade[] {
  const pronto = cacheUnidades.get(artigos)
  if (pronto) return pronto
  const lista: Unidade[] = []
  for (const a of artigos) {
    const doArtigo = palavras(`${a.titulo} ${a.palavras.join(' ')}`)
    lista.push({
      resultado: { tipo: 'artigo', artigo: a, titulo: a.titulo, texto: a.resumo },
      campos: [{ palavras: doArtigo, peso: 2.5 }, { palavras: palavras(a.resumo), peso: 1 }],
      perfis: a.perfis,
      bonus: 0,
    })
    for (const s of a.secoes) {
      lista.push({
        resultado: { tipo: 'secao', artigo: a, secao: s.id, titulo: s.titulo, texto: inicioDoTexto(s.texto) },
        campos: [{ palavras: palavras(s.titulo), peso: 3 }, { palavras: palavras(s.texto), peso: 1 }, { palavras: doArtigo, peso: 0.6 }],
        perfis: s.perfis ?? a.perfis,
        bonus: 0.1,
      })
    }
    for (const p of a.perguntas) {
      lista.push({
        resultado: { tipo: 'pergunta', artigo: a, secao: p.secao, titulo: p.pergunta, texto: p.resposta },
        campos: [{ palavras: palavras(p.pergunta), peso: 3 }, { palavras: palavras(p.resposta), peso: 1.2 }, { palavras: doArtigo, peso: 0.6 }],
        perfis: p.perfis ?? a.perfis,
        bonus: 0.3,
      })
    }
  }
  cacheUnidades.set(artigos, lista)
  return lista
}

/** Melhor combinação de uma palavra da busca (ou de um sinônimo dela) dentro de um campo */
function melhor(q: string, campo: string[]): number {
  const grupo = GRUPO_DE.get(q)
  const sinonimos = grupo === undefined ? [] : SINONIMOS[grupo].filter((s) => s !== q)
  let m = 0
  for (const d of campo) {
    m = Math.max(m, combina(q, d))
    if (m === 1) break
    for (const s of sinonimos) m = Math.max(m, 0.85 * combina(s, d))
  }
  // Campo curto e direto vale um pouco mais que um texto longo com as mesmas palavras
  return m / (1 + 0.06 * Math.max(0, campo.length - 4))
}

export function buscarAjuda(consulta: string, artigos: ArtigoAjuda[], perfil: Perfil | null, max = 8): ResultadoAjuda[] {
  const termos = [...new Set(palavras(consulta))]
  if (termos.length === 0) return []
  const lista = unidades(artigos).filter((u) => podeVer(u.resultado.artigo.perfis, perfil) && podeVer(u.perfis, perfil))
  // Nota de cada palavra da busca em cada trecho
  const notas = lista.map((u) => termos.map((q) => Math.max(...u.campos.map((c) => melhor(q, c.palavras) * c.peso))))
  // Palavra rara (desmarcar) pesa mais que palavra que está em todo lugar (cliente)
  const pesos = termos.map((_, i) => {
    const comEla = notas.filter((n) => n[i] > 0).length
    return comEla === 0 ? 0 : Math.log(1 + lista.length / comEla)
  })
  const pesoTotal = pesos.reduce((t, p) => t + p, 0)
  const resultados: ResultadoAjuda[] = []
  lista.forEach((u, k) => {
    const achadas = notas[k].filter((n) => n > 0).length
    // Com 1 ou 2 palavras, todas precisam aparecer; com mais, pelo menos metade
    if (pesoTotal === 0 || achadas / termos.length < (termos.length <= 2 ? 1 : 0.5)) return
    const cobertura = notas[k].reduce((t, n, i) => t + (n > 0 ? pesos[i] : 0), 0) / pesoTotal
    const soma = notas[k].reduce((t, n, i) => t + n * pesos[i], 0) / pesoTotal
    // Foco: pergunta ou título que fala só do que foi buscado vale mais que um que fala também de outra coisa
    const titulo = u.campos[0].palavras
    const noTitulo = titulo.filter((d) => termos.some((q) => melhor(q, [d]) > 0)).length
    const foco = titulo.length ? 0.55 + 0.45 * (noTitulo / titulo.length) : 0.55
    resultados.push({ ...u.resultado, pontos: soma * cobertura * foco + u.bonus })
  })
  resultados.sort((a, b) => b.pontos - a.pontos)
  // Uma seção só aparece se nenhuma pergunta já leva a ela entre os primeiros
  const vistos = new Set<string>()
  const finais: ResultadoAjuda[] = []
  for (const r of resultados) {
    const chave = r.tipo === 'artigo' ? `a:${r.artigo.slug}` : r.tipo === 'secao' ? `s:${r.artigo.slug}#${r.secao}` : `p:${r.titulo}`
    if (vistos.has(chave)) continue
    if (r.tipo === 'secao' && finais.some((f) => f.tipo === 'pergunta' && f.artigo === r.artigo && f.secao === r.secao)) continue
    vistos.add(chave)
    finais.push(r)
    if (finais.length >= max) break
  }
  return finais
}

// Para o teste conferir que todo grupo de sinônimos está bem escrito
export const _interno = { SINONIMOS, combina }
