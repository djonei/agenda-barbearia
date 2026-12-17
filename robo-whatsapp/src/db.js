import { EventEmitter } from 'node:events'
import { createClient } from '@supabase/supabase-js'
import { config } from './config.js'
import { inicioDeHoje } from './tempo.js'

/** Avisa a janela de acompanhamento que algo mudou. */
export const mudancas = new EventEmitter()

export const db = createClient(config.supabaseUrl, config.supabaseKey, { auth: { persistSession: false } })

const COLUNAS =
  'id, name, category, rating, reviews, phone, address, status, demo_slug, notes, contacted_at, next_action_at, lost_reason, plan_staff, is_test, robo_pausado, porta_aberta, whatsapp_jid, whatsapp_conferido, whatsapp_numero, whatsapp_ficha:demo_ficha->>whatsapp, followups, contato_nome, indicacao_pendente, business:businesses(id, name, demo_expires_at, logo_options, icone_url)'

function falhou(error, onde) {
  if (error) throw new Error(`${onde}: ${error.message}`)
}

/** Só dígitos, sem o 55: "(47) 99999-0001" → "47999990001". */
export function digitos(tel) {
  return (tel ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
}

/** Prospects que o robô pode tocar no modo atual (os excluídos na prospecção ficam de fora). */
function doModo(q) {
  return q.eq('is_test', config.modo === 'teste').is('excluido_em', null)
}

let cache = { em: 0, lista: [] }

/** Lista com cache curto: cada mensagem pessoal recebida consulta a lista para saber se é prospect. */
export async function prospects({ fresco = false } = {}) {
  if (!fresco && Date.now() - cache.em < 15_000) return cache.lista
  const { data, error } = await doModo(db.from('prospects').select(COLUNAS))
  falhou(error, 'listar prospects')
  cache = { em: Date.now(), lista: data }
  return data
}

export async function prospect(id) {
  const { data, error } = await db.from('prospects').select(COLUNAS).eq('id', id).single()
  falhou(error, 'ler prospect')
  return data
}

/** Acha o prospect pelo identificador do WhatsApp ou pelo número (compara os últimos 8 dígitos e o DDD). */
export async function prospectPorContato(jid, numero) {
  const lista = await prospects()
  const porJid = lista.find((p) => p.whatsapp_jid && p.whatsapp_jid === jid)
  if (porJid) return porJid
  if (!numero) return null
  const n = digitos(numero)
  // Celulares antigos às vezes chegam sem o 9 extra: compara DDD + últimos 8 dígitos
  const chave = (d) => (d.length >= 10 ? d.slice(0, 2) + d.slice(-8) : null)
  const alvo = chave(n)
  if (!alvo) return null
  // Pelo telefone do Google ou pelo número conferido (o WhatsApp da ficha, quando é outro)
  return lista.find((p) => [p.whatsapp_numero, p.phone].some((f) => chave(digitos(f)) === alvo)) ?? null
}

/**
 * Prospects que faltam conferir no WhatsApp (todos os modos: a conferência não manda mensagem).
 * Excluídos ficam de fora.
 */
export async function aConferir() {
  const { data, error } = await db
    .from('prospects')
    .select('id, name, status, phone, rating, reviews, whatsapp_ficha:demo_ficha->>whatsapp, ficha_pronta:demo_ficha->>conferida_em')
    .is('excluido_em', null)
    .is('whatsapp_conferido', null)
  falhou(error, 'listar números a conferir')
  return data
}

/** Grava o resultado da conferência (sem avisar a janela: não muda conversa nenhuma). */
export async function gravarConferencia(id, resultado, numero) {
  const { error } = await db
    .from('prospects')
    .update({ whatsapp_conferido: resultado, whatsapp_numero: numero ?? null, whatsapp_conferido_em: new Date().toISOString() })
    .eq('id', id)
  falhou(error, 'gravar conferência do WhatsApp')
  cache.em = 0
}

export async function atualizar(id, campos) {
  const { error } = await db.from('prospects').update(campos).eq('id', id)
  falhou(error, 'atualizar prospect')
  cache.em = 0
  mudancas.emit('mudou')
}

export function anotar(p, texto) {
  const linha = `${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(new Date())} robô: ${texto}`
  return p.notes ? `${p.notes}\n${linha}` : linha
}

export async function salvarMensagem({ prospectId, direcao, autor, texto, waId, foraDasRegras }) {
  const { error } = await db
    .from('prospect_messages')
    .upsert({ prospect_id: prospectId, direction: direcao, author: autor, body: texto, wa_id: waId ?? null, fora_das_regras: foraDasRegras ?? null }, { onConflict: 'wa_id', ignoreDuplicates: true })
  falhou(error, 'salvar mensagem')
  mudancas.emit('mudou')
}

export async function conversa(prospectId, limite = 60) {
  const { data, error } = await db
    .from('prospect_messages')
    .select('direction, author, body, created_at, automatica')
    .eq('prospect_id', prospectId)
    .order('created_at', { ascending: false })
    .limit(limite)
  falhou(error, 'ler conversa')
  return data.reverse()
}

/** Última mensagem de cada prospect com conversa nos últimos 14 dias (resposta automática do negócio não conta). */
export async function ultimasMensagens() {
  const desde = new Date(Date.now() - 14 * 86_400_000).toISOString()
  const { data, error } = await db
    .from('prospect_messages')
    .select('prospect_id, direction, created_at')
    .eq('automatica', false)
    .gte('created_at', desde)
    .order('created_at', { ascending: true })
  falhou(error, 'ler últimas mensagens')
  const ultima = new Map()
  for (const m of data) ultima.set(m.prospect_id, m)
  return ultima
}

/** Marca como resposta automática as mensagens recebidas depois da última que enviamos. */
export async function marcarAutomaticas(prospectId) {
  const { data: ultima, error: e1 } = await db
    .from('prospect_messages')
    .select('created_at')
    .eq('prospect_id', prospectId)
    .eq('direction', 'out')
    .order('created_at', { ascending: false })
    .limit(1)
  falhou(e1, 'ler última enviada')
  let q = db.from('prospect_messages').update({ automatica: true }).eq('prospect_id', prospectId).eq('direction', 'in')
  if (ultima?.[0]) q = q.gt('created_at', ultima[0].created_at)
  const { error } = await q
  falhou(error, 'marcar resposta automática')
  mudancas.emit('mudou')
}

/** Primeiras mensagens enviadas hoje (pelo robô ou pela tela). */
export async function primeirasHoje() {
  const { count, error } = await db
    .from('prospect_events')
    .select('id', { count: 'exact', head: true })
    .eq('to_status', 'mensagem_enviada')
    .gte('created_at', inicioDeHoje())
  falhou(error, 'contar envios de hoje')
  return count ?? 0
}

/**
 * Contadores do dia (Brasília) para a janela, só dos prospects do modo atual:
 * novas = receberam a primeira mensagem hoje; total = tiveram mensagem hoje, enviada ou recebida;
 * interagiram = mandaram mensagem hoje (resposta automática do negócio não conta). Novas e interagiram entram no total.
 */
export async function contadoresDoDia() {
  const desde = inicioDeHoje()
  const [lista, eventos, mensagens] = await Promise.all([
    prospects(),
    db.from('prospect_events').select('prospect_id').eq('to_status', 'mensagem_enviada').gte('created_at', desde),
    db.from('prospect_messages').select('prospect_id, direction').eq('automatica', false).gte('created_at', desde),
  ])
  falhou(eventos.error, 'contar novas conversas')
  falhou(mensagens.error, 'contar conversas do dia')
  const doModo = new Set(lista.map((p) => p.id))
  const novas = new Set(eventos.data.map((e) => e.prospect_id).filter((id) => doModo.has(id)))
  const doDia = mensagens.data.filter((m) => doModo.has(m.prospect_id))
  const total = new Set([...novas, ...doDia.map((m) => m.prospect_id)])
  const interagiram = new Set(doDia.filter((m) => m.direction === 'in').map((m) => m.prospect_id))
  return { novas: novas.size, total: total.size, interagiram: interagiram.size }
}

/** Visitas à demonstração desde o primeiro contato: sinal de interesse para o Claude. */
export async function visitasDaDemo(p) {
  if (!p.business?.id) return null
  let q = db.from('page_views').select('path, created_at').eq('business_id', p.business.id)
  if (p.contacted_at) q = q.gte('created_at', p.contacted_at)
  const { data, error } = await q
  if (error) return null
  return { total: data.length, viuComoFunciona: data.some((v) => v.path.includes('como-funciona')) }
}

/** Conversas iniciadas pelo projeto: prospects com mensagens, com a última de cada um. */
export async function resumoConversas() {
  const { data, error } = await db
    .from('prospect_messages')
    .select('prospect_id, direction, author, body, created_at')
    .order('created_at', { ascending: false })
    .limit(3000)
  falhou(error, 'ler conversas')
  const ultima = new Map()
  for (const m of data) if (!ultima.has(m.prospect_id)) ultima.set(m.prospect_id, m)
  const lista = await prospects({ fresco: true })
  return lista
    .filter((p) => ultima.has(p.id))
    .map((p) => ({
      id: p.id,
      nome: p.business?.name ?? p.name.split(/\s+[-|–]\s+/)[0].trim(),
      ramo: p.category,
      fase: p.status,
      demo: p.demo_slug,
      pausado: p.robo_pausado,
      teste: p.is_test,
      nota: (p.notes ?? '').split('\n').filter(Boolean).pop() ?? '',
      ultima: ultima.get(p.id),
    }))
    .sort((a, b) => b.ultima.created_at.localeCompare(a.ultima.created_at))
}
