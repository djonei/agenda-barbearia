import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { exec, spawn } from 'node:child_process'
import QRCode from 'qrcode'
import { PASTA } from './config.js'
import * as banco from './db.js'
import { log } from './tempo.js'

/**
 * Janela de acompanhamento: o robô serve uma página só para este computador (127.0.0.1),
 * aberta no Chrome em modo aplicativo. Mostra só as conversas de prospecção.
 */

export const PORTA = 3210
const ENDERECO = `http://127.0.0.1:${PORTA}`
const HTML = path.join(PASTA, 'painel', 'index.html')
const ouvintes = new Set()

export function notificar() {
  for (const res of ouvintes) res.write('data: mudou\n\n')
}
banco.mudancas.on('mudou', notificar)

function json(res, status, corpo) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(corpo))
}

function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let s = ''
    req.on('data', (d) => {
      s += d
      if (s.length > 20_000) req.destroy()
    })
    req.on('end', () => {
      try {
        resolve(s ? JSON.parse(s) : {})
      } catch (e) {
        reject(e)
      }
    })
  })
}

/** Abre a janela no Chrome em modo aplicativo (sem abas nem barra de endereço). */
export function abrirJanela() {
  if (process.platform !== 'win32') return log(`Janela de acompanhamento: ${ENDERECO}`)
  const args = [`--app=${ENDERECO}`, '--window-size=1200,820']
  const chrome = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((base) => path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    .find((c) => fs.existsSync(c))
  if (chrome) return spawn(chrome, args, { detached: true, stdio: 'ignore' }).unref()
  exec(`start "" chrome ${args.join(' ')}`, () => {})
  log(`Se a janela não abrir, abra no Chrome: ${ENDERECO}`)
}

/**
 * @param {{ estado: () => object, enviar: (id: string, texto: string) => Promise<void>, pausar: (id: string, pausado: boolean) => Promise<void>, ligar: (ligado: boolean) => void }} robo
 */
export function iniciarPainel(robo) {
  return new Promise((resolve, reject) => {
    const servidor = http.createServer(async (req, res) => {
      // Só atende este computador, pelo endereço local (evita páginas de fora chamando a API)
      const host = req.headers.host ?? ''
      if (host !== `127.0.0.1:${PORTA}` && host !== `localhost:${PORTA}`) return json(res, 403, { erro: 'acesso negado' })
      const url = new URL(req.url, ENDERECO)
      try {
        if (req.method === 'GET' && url.pathname === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
          return res.end(fs.readFileSync(HTML))
        }
        if (req.method === 'GET' && url.pathname === '/api/eventos') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' })
          res.write('data: oi\n\n')
          ouvintes.add(res)
          req.on('close', () => ouvintes.delete(res))
          return
        }
        if (req.method === 'GET' && url.pathname === '/api/estado') {
          const e = robo.estado()
          return json(res, 200, { ...e, qr: e.qr ? await QRCode.toDataURL(e.qr, { margin: 1, width: 280 }) : null })
        }
        if (req.method === 'GET' && url.pathname === '/api/conversas') {
          return json(res, 200, await banco.resumoConversas())
        }
        if (req.method === 'GET' && url.pathname === '/api/contadores') {
          return json(res, 200, await banco.contadoresDoDia())
        }
        if (req.method === 'GET' && url.pathname === '/api/conversa') {
          const id = url.searchParams.get('id')
          const [p, mensagens] = await Promise.all([banco.prospect(id), banco.conversa(id, 300)])
          return json(res, 200, {
            id: p.id,
            nome: p.business?.name ?? p.name,
            fase: p.status,
            demo: p.demo_slug,
            pausado: p.robo_pausado,
            teste: p.is_test,
            telefone: p.phone,
            notas: p.notes,
            mensagens,
          })
        }
        // Ações exigem um cabeçalho que formulários de outros sites não conseguem enviar
        if (req.method === 'POST' && req.headers['x-robo'] !== '1') return json(res, 403, { erro: 'acesso negado' })
        if (req.method === 'POST' && url.pathname === '/api/enviar') {
          const { id, texto } = await lerCorpo(req)
          if (!id || !texto?.trim()) return json(res, 400, { erro: 'mensagem vazia' })
          await robo.enviar(id, texto.trim())
          return json(res, 200, { ok: true })
        }
        if (req.method === 'POST' && url.pathname === '/api/robo') {
          const { id, pausado } = await lerCorpo(req)
          await robo.pausar(id, !!pausado)
          return json(res, 200, { ok: true })
        }
        if (req.method === 'POST' && url.pathname === '/api/ligado') {
          const { ligado } = await lerCorpo(req)
          robo.ligar(!!ligado)
          return json(res, 200, { ok: true })
        }
        json(res, 404, { erro: 'não encontrado' })
      } catch (e) {
        json(res, 500, { erro: e.message })
      }
    })
    servidor.on('error', reject)
    servidor.listen(PORTA, '127.0.0.1', () => resolve(servidor))
  })
}
