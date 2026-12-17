import fs from 'node:fs'
import { execFile } from 'node:child_process'
import path from 'node:path'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  isLidUser,
  isPnUser,
  jidNormalizedUser,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys'
import { PASTA, config } from './config.js'
import * as banco from './db.js'
import { decidir, TAREFA_RESPOSTA, tarefaAcompanhamento, tarefaRetomada } from './cerebro.js'
import { mensagemIndicado, primeiraMensagem } from './mensagens.js'
import { pedidoDeEndereco } from './pedidos.js'
import { foneBrasil, numerosDeContato, prioridadeDaConferencia } from './contato.js'
import { esperar, hoje, horarioComercial, horarioDeResposta, log, somarDias } from './tempo.js'
import { abrirJanela, iniciarPainel, notificar } from './painel.js'

const SESSAO = path.join(PASTA, '.sessao-whatsapp')
/** Chave da janela: desligado, o robô não envia nada (fica guardado neste computador e vale ao religar). */
const ARQUIVO_LIGADO = path.join(PASTA, '.estado-robo.json')

function lerLigado() {
  try {
    return JSON.parse(fs.readFileSync(ARQUIVO_LIGADO, 'utf8')).ligado !== false
  } catch {
    return true
  }
}
let ligado = lerLigado()

let sock = null
let meuJid = null
let meuLid = null
/** Mensagens que o próprio robô enviou: para não confundir com o Djonei digitando no celular. */
const enviadasPeloRobo = new Set()
/** Conteúdo das mensagens enviadas, para reenvio quando o WhatsApp pedir. */
const cacheEnvio = new Map()
const falhas = new Map()
/** Textos sendo enviados agora: o aviso do próprio envio pode chegar antes do envio terminar. */
const textosEnviando = new Set()
/** Última mensagem recebida de cada prospect, para marcar como lida ao responder. */
const ultimaRecebida = new Map()
/** Última mensagem do cliente já tratada (quando a decisão foi não responder nada). */
const tratadaAte = new Map()
let conectado = false
/** QR code pendente de leitura (aparece na janela). */
let qrAtual = null
let ocupado = false
let proximaPrimeira = 0

// ---------- WhatsApp ----------

const AUDIO = '[mandou um áudio]'

function textoDa(msg) {
  const m = msg.message ?? {}
  const t =
    m.conversation ??
    m.extendedTextMessage?.text ??
    m.imageMessage?.caption ??
    m.videoMessage?.caption ??
    m.documentMessage?.caption ??
    m.ephemeralMessage?.message?.conversation ??
    m.ephemeralMessage?.message?.extendedTextMessage?.text
  if (t) return t
  if (m.audioMessage) return AUDIO
  if (m.imageMessage) return '[mandou uma imagem]'
  if (m.videoMessage) return '[mandou um vídeo]'
  if (m.stickerMessage) return '[mandou uma figurinha]'
  if (m.documentMessage) return '[mandou um documento]'
  const contatos = m.contactMessage ? [m.contactMessage] : (m.contactsArrayMessage?.contacts ?? [])
  if (contatos.length) {
    const lista = contatos.map((c) => {
      const fone = c.vcard?.match(/waid=(\d+)/)?.[1] ?? c.vcard?.match(/TEL[^:]*:([+\d\s()-]+)/)?.[1]?.replace(/\D/g, '')
      return `${c.displayName ?? 'sem nome'}${fone ? `, ${fone}` : ''}`
    })
    return `[mandou o contato: ${lista.join('; ')}]`
  }
  if (m.reactionMessage) return null // reação não é conversa
  if (m.protocolMessage || m.senderKeyDistributionMessage) return null
  return '[mandou uma mensagem sem texto]'
}

/** Número de telefone (só dígitos) de quem está na conversa, resolvendo o LID quando preciso. */
async function numeroDa(chave) {
  const candidatos = [chave.remoteJid, chave.remoteJidAlt]
  const pn = candidatos.find((j) => j && isPnUser(j))
  if (pn) return jidNormalizedUser(pn).split('@')[0]
  const lid = candidatos.find((j) => j && isLidUser(j))
  if (lid) {
    try {
      const achado = await sock.signalRepository.lidMapping.getPNForLID(lid)
      if (achado) return jidNormalizedUser(achado).split('@')[0]
    } catch {
      // sem mapeamento ainda
    }
  }
  return null
}

const ehMeuChat = (jid) => {
  const j = jidNormalizedUser(jid)
  return j === meuJid || (meuLid && j === meuLid)
}

async function enviar(jid, texto) {
  textosEnviando.add(texto)
  setTimeout(() => textosEnviando.delete(texto), 60_000)
  const r = await sock.sendMessage(jid, { text: texto })
  if (r?.key?.id) {
    enviadasPeloRobo.add(r.key.id)
    cacheEnvio.set(r.key.id, r.message)
  }
  return r
}

const doRobo = (chave, texto) => enviadasPeloRobo.has(chave.id) || textosEnviando.has(texto)

/** Digita como gente: pausa proporcional ao tamanho da mensagem. */
async function enviarComCalma(jid, mensagens) {
  const ids = []
  for (const [i, texto] of mensagens.entries()) {
    await esperar(Math.min(2500 + texto.length * 45, 14_000) + (i ? 1500 : 0))
    const r = await enviar(jid, texto)
    ids.push(r?.key?.id ?? null)
  }
  return ids
}

async function avisarDjonei(texto) {
  const destino = config.avisar ? `${config.avisar}@s.whatsapp.net` : meuJid
  if (!destino) return
  try {
    await enviar(destino, `🤖 Robô de prospecção\n\n${texto}`)
  } catch (e) {
    log('Não consegui enviar o aviso:', e.message)
  }
}

// ---------- Mensagens recebidas ----------

async function aoReceber({ messages, type }) {
  if (type !== 'notify' && type !== 'append') return
  for (const msg of messages) {
    // Ignora histórico antigo que o WhatsApp reenvia ao conectar
    const idadeMin = (Date.now() / 1000 - Number(msg.messageTimestamp ?? 0)) / 60
    if (idadeMin > (msg.key.fromMe ? 10 : 24 * 60)) continue
    try {
      await tratarMensagem(msg)
    } catch (e) {
      log('Erro ao tratar mensagem:', e.message)
    }
  }
}

async function tratarMensagem(msg) {
  const chave = msg.key
  const jid = chave.remoteJid
  if (!jid || jid.endsWith('@g.us') || jid === 'status@broadcast' || jid.endsWith('@newsletter')) return
  const texto = textoDa(msg)
  if (!texto) return

  // Comandos do Djonei: na conversa com ele mesmo (ou vindos do número de avisos)
  const doNumeroDeAvisos = config.avisar && !chave.fromMe && (await numeroDa(chave))?.endsWith(config.avisar.slice(-8))
  if ((chave.fromMe && ehMeuChat(jid)) || doNumeroDeAvisos) {
    if (!doRobo(chave, texto)) await comando(texto)
    return
  }

  const numero = await numeroDa(chave)
  const p = await banco.prospectPorContato(jidNormalizedUser(jid), numero)
  if (!p) {
    // Pedido de nome de site de um número que não está na prospecção (ex.: celular pessoal do dono): só avisa
    if (!chave.fromMe && pedidoDeEndereco(texto)) {
      await avisarDjonei(`Pedido de nome de site de um número fora da prospecção (${numero ?? 'sem número'}):\n"${texto.slice(0, 300)}"`)
    }
    return // conversa pessoal: o robô ignora
  }

  if (!p.whatsapp_jid || p.whatsapp_jid !== jidNormalizedUser(jid)) {
    await banco.atualizar(p.id, { whatsapp_jid: jidNormalizedUser(jid) })
  }

  if (chave.fromMe) {
    if (doRobo(chave, texto)) return
    // O Djonei escreveu pelo celular nessa conversa: ele assumiu
    await banco.salvarMensagem({ prospectId: p.id, direcao: 'out', autor: 'djonei', texto, waId: chave.id })
    if (!p.robo_pausado) {
      await banco.atualizar(p.id, { robo_pausado: true })
      log(`${p.name}: você escreveu pelo celular, robô pausado nessa conversa.`)
    }
    return
  }

  await banco.salvarMensagem({ prospectId: p.id, direcao: 'in', autor: 'cliente', texto, waId: chave.id })
  ultimaRecebida.set(p.id, chave)
  log(`${p.name} escreveu: ${texto.slice(0, 80)}`)
  // Pediu um nome de site pela demo ("Quero este nome"): o robô não trata disso, a conversa passa para o Djonei
  const endereco = pedidoDeEndereco(texto)
  if (endereco) {
    const nome = p.business?.name ?? p.name
    await banco.atualizar(p.id, { robo_pausado: true, notes: banco.anotar(p, `pediu o endereço www.${endereco}; passou para o Djonei`) })
    p.robo_pausado = true
    log(`${p.name}: pediu o endereço ${endereco}, passou para você.`)
    await avisarDjonei(
      `${nome} quer o endereço www.${endereco} para o site. Pausei o robô nessa conversa: responda pelo celular.\n\nPara o robô voltar a responder: escreva aqui "retomar ${nome.split(' ')[0].toLowerCase()}".`,
    )
    return
  }
  // Robô desligado na janela: a conversa passa para o Djonei, para não ser respondida ao religar
  if (!ligado && !p.robo_pausado && p.status !== 'cliente' && (p.status !== 'perdido' || p.porta_aberta)) {
    await banco.atualizar(p.id, { robo_pausado: true })
    p.robo_pausado = true
    log(`${p.name}: escreveu com o robô desligado, passou para você.`)
  }
  // Perdido com porta aberta ("não" educado): o robô lê a mensagem no ciclo e decide se responde
  if (p.robo_pausado || p.status === 'cliente' || (p.status === 'perdido' && !p.porta_aberta)) {
    await avisarDjonei(`${p.business?.name ?? p.name} escreveu (conversa com você, robô não responde):\n"${texto.slice(0, 300)}"`)
    return
  }
  // Áudio: o robô não ouve, então a conversa passa sempre para o Djonei
  if (texto === AUDIO) {
    const nome = p.business?.name ?? p.name
    await banco.atualizar(p.id, { robo_pausado: true, notes: banco.anotar(p, 'mandou áudio; passou para o Djonei') })
    log(`${p.name}: mandou áudio, passou para você.`)
    await avisarDjonei(
      `${nome} mandou um áudio. Pausei o robô nessa conversa: ouça e responda pelo celular.\n\nPara o robô voltar a responder: escreva aqui "retomar ${nome.split(' ')[0].toLowerCase()}".`,
    )
  }
}

async function comando(texto) {
  const t = texto.trim().toLowerCase()
  const m = t.match(/^(retomar|pausar)\s+(.+)$/)
  if (!m) return
  const alvo = m[2]
  const lista = await banco.prospects({ fresco: true })
  const achados = lista.filter((p) => (p.business?.name ?? p.name).toLowerCase().includes(alvo))
  if (achados.length !== 1) {
    await avisarDjonei(achados.length ? `Achei ${achados.length} negócios com "${alvo}". Seja mais específico.` : `Não achei negócio com "${alvo}".`)
    return
  }
  const pausar = m[1] === 'pausar'
  await banco.atualizar(achados[0].id, { robo_pausado: pausar })
  if (!pausar) {
    falhas.delete(achados[0].id)
    tratadaAte.delete(achados[0].id)
  }
  await avisarDjonei(`${achados[0].business?.name ?? achados[0].name}: robô ${pausar ? 'pausado' : 'retomado'}.`)
}

// ---------- Ciclo: responder, primeiras mensagens, acompanhamentos ----------

async function ciclo() {
  if (!ligado || ocupado || !sock || !conectado) return
  ocupado = true
  try {
    await responderPendentes()
    await acompanhar()
    await contatarIndicado()
    await primeiraDoDia()
  } catch (e) {
    log('Erro no ciclo:', e.message)
  } finally {
    ocupado = false
  }
}

const podeAgir = (p) => (falhas.get(p.id) ?? 0) < 3

async function registrarFalha(p, e) {
  const n = (falhas.get(p.id) ?? 0) + 1
  falhas.set(p.id, n)
  log(`${p.name}: falhou (${n}/3): ${e.message}`)
  if (n === 3) {
    await banco.atualizar(p.id, { robo_pausado: true })
    await avisarDjonei(`${p.business?.name ?? p.name}: não consegui responder (${e.message.slice(0, 150)}). Pausei essa conversa; assuma pelo celular.`)
  }
}

async function responderPendentes() {
  if (config.modo === 'real' && !horarioDeResposta()) return
  const ultimas = await banco.ultimasMensagens()
  const lista = await banco.prospects({ fresco: true })
  for (const p of lista) {
    const u = ultimas.get(p.id)
    if (!u || u.direction !== 'in') continue
    if (p.robo_pausado || p.status === 'cliente' || (p.status === 'perdido' && !p.porta_aberta) || !p.whatsapp_jid || !podeAgir(p)) continue
    if (Date.now() - Date.parse(u.created_at) < config.esperaRespostaMs) continue
    if (tratadaAte.get(p.id) === u.created_at) continue // já decidiu não dizer nada
    try {
      await responder(p)
      tratadaAte.set(p.id, u.created_at)
      falhas.delete(p.id)
    } catch (e) {
      await registrarFalha(p, e)
    }
  }
}

async function responder(p) {
  const historico = await banco.conversa(p.id)
  const visitas = await banco.visitasDaDemo(p)
  log(`${p.name}: pensando na resposta...`)
  const d = await decidir(p, historico, visitas, TAREFA_RESPOSTA)

  // Resposta automática do WhatsApp do negócio: não responde, não passa para o Djonei e não conta como
  // resposta (os acompanhamentos seguem como se ninguém tivesse respondido)
  if (d.resposta_automatica) {
    await banco.marcarAutomaticas(p.id)
    await banco.atualizar(p.id, { notes: banco.anotar(p, d.nota || 'resposta automática do WhatsApp deles') })
    log(`${p.name}: resposta automática do WhatsApp deles, segue esperando uma pessoa.`)
    return
  }

  // Marca como lida só na hora de responder, como uma pessoa faria
  const chave = ultimaRecebida.get(p.id)
  if (chave) await sock.readMessages([chave]).catch(() => {})

  const ids = await enviarComCalma(p.whatsapp_jid, d.mensagens)
  for (const [i, texto] of d.mensagens.entries()) {
    await banco.salvarMensagem({ prospectId: p.id, direcao: 'out', autor: 'robo', texto, waId: ids[i], foraDasRegras: i === 0 ? d.fora_das_regras : null })
  }

  // Em conversa (respondeu/negociando), o robô retoma sozinho se o cliente sumir: 2 dias depois da última resposta
  const emConversa = FASES_EM_CONVERSA.includes(d.fase) && d.mensagens.length > 0 && !d.passar_para_djonei
  const campos = {
    status: d.fase,
    next_action_at: emConversa ? somarDias(hoje(), RETOMADA_DIAS[0]) : d.proxima_acao_em,
    notes: banco.anotar(p, d.nota),
    followups: 0,
    contacted_at: new Date().toISOString(),
  }
  if (d.fase === 'perdido') campos.lost_reason = d.motivo_perda ?? 'Sem interesse'
  else if (p.status === 'perdido') campos.lost_reason = null // voltou a conversar depois de um "não" educado
  campos.porta_aberta = d.porta_aberta
  if (d.passar_para_djonei) campos.robo_pausado = true
  await banco.atualizar(p.id, campos)
  log(`${p.name}: ${d.mensagens.length} mensagem(ns) enviada(s), fase ${d.fase}${d.passar_para_djonei ? ', passou para você' : ''}.`)

  if (d.novo_contato && !d.passar_para_djonei) await trocarContato(p, d.novo_contato)

  if (!d.passar_para_djonei && d.aviso_para_djonei?.trim()) {
    const situacao = d.fase === 'perdido' ? 'Marquei como perdido.' : 'O robô continua respondendo.'
    await avisarDjonei(`${p.business?.name ?? p.name}: ${d.aviso_para_djonei.trim()}\n\n(${situacao})`)
  }
  if (d.passar_para_djonei) {
    await avisarDjonei(
      `${p.business?.name ?? p.name} precisa de você. Pausei o robô nessa conversa.\n\n${d.aviso_para_djonei}\n\nPara o robô voltar a responder: escreva aqui "retomar ${(p.business?.name ?? p.name).split(' ')[0].toLowerCase()}".`,
    )
  }
}

/** Fases em que o cliente já conversou: se ele sumir, o robô retoma o contato. */
const FASES_EM_CONVERSA = ['respondeu', 'negociando']
/** Dias de silêncio antes da 1ª retomada, entre a 1ª e a 2ª, e depois da 2ª até avisar o Djonei. */
const RETOMADA_DIAS = [2, 5, 3]

/** Só dígitos, sem o 55 do Brasil: DDD + número. */

/** Quem respondeu não é o responsável e passou o contato de quem é: o negócio passa a ser desse contato. */
async function trocarContato(antes, novo) {
  const p = await banco.prospect(antes.id) // relido: a resposta acabou de atualizar as anotações
  const nome = p.business?.name ?? p.name
  const fone = foneBrasil(novo.telefone)
  if (!fone) {
    await avisarDjonei(`${nome}: passaram o contato do responsável, mas não entendi o número ("${novo.telefone}"). Confira a conversa.`)
    return
  }
  if (banco.digitos(p.phone).endsWith(fone.slice(-8))) return // é o mesmo número
  await banco.atualizar(p.id, {
    phone: fone,
    contato_nome: novo.nome?.trim() || null,
    whatsapp_jid: null,
    indicacao_pendente: true,
    next_action_at: null,
    followups: 0,
    notes: banco.anotar(p, `indicou o responsável ${novo.nome ?? ''} (${fone}); número anterior ${p.phone ?? '?'}`.replace('  ', ' ')),
  })
  log(`${p.name}: indicaram o responsável ${novo.nome ?? ''} (${fone}).`)
  await avisarDjonei(`${nome}: quem respondeu não é o responsável e passou o contato de ${novo.nome ?? 'quem é'} (${fone}). Vou escrever para essa pessoa no próximo horário comercial.`)
}

/** Primeira mensagem ao responsável indicado (uma por ciclo, em horário comercial). */
async function contatarIndicado() {
  if (config.modo === 'real' && !horarioComercial()) return
  const lista = await banco.prospects({ fresco: true })
  const p = lista.find((x) => x.indicacao_pendente && !x.robo_pausado && x.demo_slug && podeAgir(x))
  if (!p) return
  const nome = p.business?.name ?? p.name
  try {
    const [existe] = await sock.onWhatsApp(`55${banco.digitos(p.phone)}`)
    if (!existe?.exists) {
      await banco.atualizar(p.id, { indicacao_pendente: false, robo_pausado: true, notes: banco.anotar(p, 'número indicado sem WhatsApp') })
      await avisarDjonei(`${nome}: o número indicado do responsável (${p.phone}) não tem WhatsApp. Pausei esse contato; veja com você.`)
      return
    }
    const jid = jidNormalizedUser(existe.jid)
    const texto = mensagemIndicado(p)
    const [id] = await enviarComCalma(jid, [texto])
    await banco.salvarMensagem({ prospectId: p.id, direcao: 'out', autor: 'robo', texto, waId: id })
    await banco.atualizar(p.id, {
      status: 'mensagem_enviada',
      whatsapp_jid: jid,
      indicacao_pendente: false,
      followups: 0,
      next_action_at: somarDias(hoje(), 3),
      contacted_at: new Date().toISOString(),
      notes: banco.anotar(p, `primeira mensagem ao responsável indicado`),
    })
    log(`${p.name}: mensagem enviada ao responsável indicado.`)
  } catch (e) {
    await registrarFalha(p, e)
  }
}

async function acompanhar() {
  if (config.modo === 'real' && !horarioComercial()) return
  const ultimas = await banco.ultimasMensagens()
  const lista = await banco.prospects({ fresco: true })
  for (const p of lista) {
    if (FASES_EM_CONVERSA.includes(p.status)) {
      if (await retomar(p, ultimas.get(p.id))) return // um por ciclo, para espaçar
      continue
    }
    if (p.status !== 'mensagem_enviada' || p.robo_pausado || !p.whatsapp_jid || !p.next_action_at || !podeAgir(p)) continue
    if (p.next_action_at > hoje()) continue
    const u = ultimas.get(p.id)
    if (u && u.direction === 'in') continue // respondeu: é com o responderPendentes
    try {
      if (p.followups >= 2) {
        await banco.atualizar(p.id, { status: 'perdido', lost_reason: 'Não respondeu', next_action_at: null, notes: banco.anotar(p, 'sem resposta depois de 2 acompanhamentos') })
        log(`${p.name}: sem resposta, marcado como perdido.`)
        continue
      }
      const n = p.followups + 1
      const d = await decidir(p, await banco.conversa(p.id), await banco.visitasDaDemo(p), tarefaAcompanhamento(n))
      if (!d.mensagens.length) continue
      const ids = await enviarComCalma(p.whatsapp_jid, d.mensagens.slice(0, 1))
      await banco.salvarMensagem({ prospectId: p.id, direcao: 'out', autor: 'robo', texto: d.mensagens[0], waId: ids[0], foraDasRegras: d.fora_das_regras })
      await banco.atualizar(p.id, {
        followups: n,
        next_action_at: somarDias(hoje(), n === 1 ? 4 : 3),
        contacted_at: new Date().toISOString(),
        notes: banco.anotar(p, `acompanhamento ${n} enviado`),
      })
      log(`${p.name}: acompanhamento ${n} enviado.`)
      return // um por ciclo, para espaçar
    } catch (e) {
      await registrarFalha(p, e)
    }
  }
}

/**
 * Cliente que conversou e parou de responder: até 2 retomadas (2 e 7 dias depois da última resposta do robô).
 * Sem resposta, avisa o Djonei e para; não marca como perdido, porque a pessoa já mostrou interesse.
 * Devolve true quando enviou algo.
 */
async function retomar(p, ultima) {
  if (p.robo_pausado || !p.whatsapp_jid || !p.next_action_at || !podeAgir(p)) return false
  if (p.next_action_at > hoje()) return false
  if (!ultima || ultima.direction === 'in') return false // a última palavra é do cliente: é com o responderPendentes
  const nome = p.business?.name ?? p.name
  try {
    if (p.followups >= 2) {
      await banco.atualizar(p.id, { next_action_at: null, notes: banco.anotar(p, 'sumiu depois de 2 retomadas; com o Djonei') })
      await avisarDjonei(
        `${nome} conversou, mas não respondeu às 2 retomadas. Parei de escrever para esse contato.\n\nSe quiser tentar de novo, escreva você mesmo pelo celular ou marque como perdido no painel.`,
      )
      log(`${p.name}: sem resposta depois de 2 retomadas, avisei você.`)
      return false
    }
    const n = p.followups + 1
    const d = await decidir(p, await banco.conversa(p.id), await banco.visitasDaDemo(p), tarefaRetomada(n))
    if (!d.mensagens.length) return false
    const ids = await enviarComCalma(p.whatsapp_jid, d.mensagens.slice(0, 1))
    await banco.salvarMensagem({ prospectId: p.id, direcao: 'out', autor: 'robo', texto: d.mensagens[0], waId: ids[0], foraDasRegras: d.fora_das_regras })
    await banco.atualizar(p.id, {
      followups: n,
      next_action_at: somarDias(hoje(), RETOMADA_DIAS[n]),
      contacted_at: new Date().toISOString(),
      notes: banco.anotar(p, `retomada ${n} enviada`),
    })
    log(`${p.name}: retomada ${n} enviada.`)
    return true
  } catch (e) {
    await registrarFalha(p, e)
    return false
  }
}

async function primeiraDoDia() {
  if (config.modo === 'real') {
    if (!horarioComercial() || Date.now() < proximaPrimeira) return
    if ((await banco.primeirasHoje()) >= config.limiteDia) return
  }
  const lista = await banco.prospects({ fresco: true })
  const candidatos = lista
    // Só número conferido: o WhatsApp da ficha ou o telefone do Google, celular ou fixo
    .filter((p) => p.status === 'demo_criada' && p.demo_slug && !p.whatsapp_jid && !p.robo_pausado)
    .filter((p) => p.whatsapp_conferido === 'tem' && p.whatsapp_numero)
    // Trava: demo sem logo ou sem ícone (geração falhou no meio) não vai; o painel mostra "Sem imagens"
    .filter((p) => p.business?.logo_options?.length > 0 && p.business?.icone_url)
    .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || (b.reviews ?? 0) - (a.reviews ?? 0))
  const p = candidatos[0]
  if (!p) return

  const numero = `55${p.whatsapp_numero}`
  const [existe] = await sock.onWhatsApp(numero)
  if (!existe?.exists) {
    await banco.atualizar(p.id, { whatsapp_jid: 'sem_whatsapp', whatsapp_conferido: 'nao_tem', notes: banco.anotar(p, 'número sem WhatsApp') })
    log(`${p.name}: número sem WhatsApp, pulei.`)
    return
  }
  const jid = jidNormalizedUser(existe.jid)
  const texto = primeiraMensagem(p)
  const [id] = await enviarComCalma(jid, [texto])
  await banco.salvarMensagem({ prospectId: p.id, direcao: 'out', autor: 'robo', texto, waId: id })
  await banco.atualizar(p.id, {
    status: 'mensagem_enviada',
    whatsapp_jid: jid,
    followups: 0,
    next_action_at: somarDias(hoje(), 3),
    notes: banco.anotar(p, 'primeira mensagem enviada'),
  })
  const [min, max] = config.intervaloPrimeiraMin
  proximaPrimeira = Date.now() + (min + Math.random() * (max - min)) * 60_000
  log(`${p.name}: primeira mensagem enviada.`)
}

// ---------- Conferência dos números ----------

/**
 * Pergunta ao WhatsApp, sem mandar mensagem, se o número do negócio tem conta: primeiro o da ficha, depois o do Google.
 * Roda com o robô conectado, mesmo desligado na janela (não fala com ninguém), um negócio a cada poucos segundos.
 */
let conferindo = false
async function conferirNumeros() {
  if (conferindo || !sock || !conectado) return
  conferindo = true
  let feitos = 0
  try {
    const fila = (await banco.aConferir()).sort(
      (a, b) =>
        prioridadeDaConferencia(a) - prioridadeDaConferencia(b) ||
        (Number(b.rating) || 0) * (b.reviews ?? 0) - (Number(a.rating) || 0) * (a.reviews ?? 0)
    )
    for (const p of fila) {
      if (!sock || !conectado) break
      const numeros = numerosDeContato(p)
      let achado = null
      for (const n of numeros) {
        const [existe] = await sock.onWhatsApp(`55${n}`)
        if (existe?.exists) {
          achado = n
          break
        }
        await new Promise((r) => setTimeout(r, 1500))
      }
      await banco.gravarConferencia(p.id, !numeros.length ? 'sem_numero' : achado ? 'tem' : 'nao_tem', achado)
      feitos++
      await new Promise((r) => setTimeout(r, 2500 + Math.random() * 2000))
    }
  } catch (e) {
    log('Erro ao conferir números:', e.message)
  } finally {
    conferindo = false
    if (feitos) {
      log(`Conferi ${feitos} ${feitos === 1 ? 'número' : 'números'} no WhatsApp.`)
      banco.mudancas.emit('mudou')
    }
  }
}

// ---------- Conexão ----------

async function conectar() {
  const { state, saveCreds } = await useMultiFileAuthState(SESSAO)
  let version
  try {
    ;({ version } = await fetchLatestBaileysVersion())
  } catch {
    version = undefined
  }
  sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: Browsers.windows('Chrome'),
    markOnlineOnConnect: false, // o celular continua recebendo notificações
    syncFullHistory: false,
    getMessage: async (chave) => cacheEnvio.get(chave.id),
  })
  sock.ev.on('creds.update', saveCreds)
  sock.ev.on('messages.upsert', aoReceber)
  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      qrAtual = qr
      notificar()
      console.log('\nNo celular: WhatsApp > Configurações > Dispositivos conectados > Conectar dispositivo. Leia este código:\n')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') {
      meuJid = jidNormalizedUser(sock.user.id)
      meuLid = sock.user.lid ? jidNormalizedUser(sock.user.lid) : null
      conectado = true
      qrAtual = null
      notificar()
      log(`Conectado ao WhatsApp ${meuJid.split('@')[0]}. Modo ${config.modo.toUpperCase()}.`)
      setTimeout(conferirNumeros, 5000)
    }
    if (connection === 'close') {
      conectado = false
      notificar()
      const codigo = lastDisconnect?.error?.output?.statusCode
      if (codigo === DisconnectReason.loggedOut) {
        log('O WhatsApp desconectou este robô. Apagando a sessão; rode de novo e leia o QR code.')
        fs.rmSync(SESSAO, { recursive: true, force: true })
        process.exit(1)
      }
      log(`Conexão caiu (${codigo ?? 'sem código'}). Reconectando em 5 segundos...`)
      sock = null
      setTimeout(conectar, 5000)
    }
  })
}

// ---------- Janela de acompanhamento ----------

/** Mensagem escrita pelo Djonei na janela: sai do número dele e o robô deixa a conversa com ele. */
async function enviarComoDjonei(id, texto) {
  if (!conectado) throw new Error('WhatsApp desconectado')
  const p = await banco.prospect(id)
  if (!p.whatsapp_jid || p.whatsapp_jid === 'sem_whatsapp') throw new Error('contato sem WhatsApp')
  const r = await enviar(p.whatsapp_jid, texto)
  await banco.salvarMensagem({ prospectId: p.id, direcao: 'out', autor: 'djonei', texto, waId: r?.key?.id })
  await banco.atualizar(p.id, { robo_pausado: true, contacted_at: new Date().toISOString() })
}

const robo = {
  estado: () => ({ conectado, ligado, numero: meuJid?.split('@')[0] ?? null, modo: config.modo, qr: conectado ? null : qrAtual }),
  ligar: (valor) => {
    ligado = !!valor
    fs.writeFileSync(ARQUIVO_LIGADO, JSON.stringify({ ligado, em: new Date().toISOString() }))
    log(ligado ? 'Robô ligado na janela: volta a enviar mensagens.' : 'Robô desligado na janela: não envia nada até ser ligado.')
    notificar()
  },
  enviar: enviarComoDjonei,
  pausar: async (id, pausado) => {
    await banco.atualizar(id, { robo_pausado: pausado })
    if (!pausado) {
      // Devolvido ao robô: ele reavalia a última mensagem do cliente
      falhas.delete(id)
      tratadaAte.delete(id)
    }
  },
}

try {
  await iniciarPainel(robo)
} catch (e) {
  if (e.code === 'EADDRINUSE') {
    // Já tem um robô rodando: só abre a janela dele
    log('O robô já está rodando. Abrindo a janela de acompanhamento.')
    abrirJanela()
    process.exit(0)
  }
  throw e
}

log(`Robô de prospecção do meunegocio.vip, modo ${config.modo.toUpperCase()}${config.modo === 'teste' ? ' (só prospects de teste, a qualquer hora)' : ''}.`)
if (!ligado) log('O robô está desligado na janela: não envia nada até ser ligado.')
abrirJanela()
await conectar()
setInterval(ciclo, 10_000)
setInterval(conferirNumeros, 60_000)

// Baixa os ajustes das regras (docs/prospeccao-whatsapp.md) sem precisar de git pull manual.
// As regras valem na hora; mudança no código do robô só vale depois de religar.
function atualizarRegras() {
  execFile('git', ['pull', '--ff-only'], { cwd: path.resolve(PASTA, '..'), env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, windowsHide: true }, (erro, saida, falha) => {
    if (erro) return log('Não consegui baixar atualizações:', (falha || erro.message).trim().slice(0, 200))
    if (!saida.includes('Already up to date') && !saida.includes('Já está atualizado') && saida.trim()) log('Atualizações baixadas.', saida.includes('robo-whatsapp/') ? 'Religue o robô para aplicar as mudanças no código.' : '')
  })
}
atualizarRegras()
setInterval(atualizarRegras, 5 * 60_000)
