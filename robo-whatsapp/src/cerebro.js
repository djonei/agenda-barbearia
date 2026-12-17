import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { PASTA, REGRAS, config, FASES, MOTIVOS_PERDA } from './config.js'
import { agoraTexto, quando } from './tempo.js'

/**
 * O "cérebro" do robô: chama o Claude Code em modo automático (claude -p), com a conta
 * do plano do Djonei numa configuração separada (.claude-robo), sem ferramentas.
 */

const CONFIG_CLAUDE = path.join(PASTA, '.claude-robo')
const TRABALHO = path.join(PASTA, '.trabalho')

function acharClaude() {
  if (process.platform !== 'win32') return 'claude'
  try {
    const achados = execFileSync('where.exe', ['claude'], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean)
    const exe = achados.find((c) => c.toLowerCase().endsWith('.exe'))
    if (exe) return exe
  } catch {
    // segue para o erro abaixo
  }
  console.error('Não achei o claude.exe. Instale o Claude Code pelo instalador oficial (PowerShell): irm https://claude.ai/install.ps1 | iex')
  process.exit(1)
}

const CLAUDE = acharClaude()

const ESQUEMA = {
  type: 'object',
  properties: {
    mensagens: {
      type: 'array',
      items: { type: 'string' },
      maxItems: 2,
      description: 'Mensagens a enviar agora, na ordem. Normalmente UMA; duas só se o cliente fez duas perguntas diferentes. Vazio quando não há nada a dizer.',
    },
    fase: { type: 'string', enum: FASES, description: 'Fase do negócio depois desta conversa.' },
    proxima_acao_em: {
      type: ['string', 'null'],
      description: 'Data (AAAA-MM-DD) do próximo contato se o cliente não responder; null se não houver.',
    },
    nota: { type: 'string', description: 'Resumo curto (até 120 caracteres) do que aconteceu, para o painel.' },
    passar_para_djonei: {
      type: 'boolean',
      description: 'true quando as regras mandam o Djonei assumir (o robô para de responder esse contato).',
    },
    aviso_para_djonei: {
      type: 'string',
      description:
        'Mensagem para o Djonei: quando passar_para_djonei, o que o cliente quer e uma sugestão de resposta; quando as regras pedem só avisar (sem assumir), o aviso. Senão, vazio.',
    },
    fora_das_regras: {
      type: 'string',
      description:
        'Vazio se tudo o que você escreveu tem base nas REGRAS. Senão, diga em uma frase o que você disse sem base nas regras e por quê (para a revisão do Djonei).',
    },
    novo_contato: {
      type: ['object', 'null'],
      properties: {
        nome: { type: ['string', 'null'], description: 'Nome do responsável, se foi dito.' },
        telefone: { type: 'string', description: 'WhatsApp do responsável, como a pessoa passou (com DDD).' },
      },
      required: ['nome', 'telefone'],
      description:
        'Só quando quem respondeu não é o responsável e passou o WhatsApp de quem é. O robô troca o contato do negócio e escreve para o responsável. Senão, null.',
    },
    motivo_perda: { type: ['string', 'null'], enum: [...MOTIVOS_PERDA, null], description: 'Só quando a fase for perdido.' },
    porta_aberta: {
      type: 'boolean',
      description:
        'Só quando a fase for perdido: true se foi um "não" educado (seção Recusa logo de cara), para o robô ler e responder se a pessoa voltar a escrever; false em pedido para parar, irritação ou motivo definitivo. Nas outras fases, false.',
    },
    resposta_automatica: {
      type: 'boolean',
      description:
        'true quando as mensagens novas do cliente são a resposta automática do WhatsApp do negócio (saudação, ausência, link de agendamento), não uma pessoa. Aí: mensagens vazio, fase atual, passar_para_djonei false e, na nota, o que a resposta mostrou (ex.: qual aplicativo de agendamento usam).',
    },
  },
  required: ['mensagens', 'fase', 'proxima_acao_em', 'nota', 'passar_para_djonei', 'aviso_para_djonei', 'fora_das_regras', 'novo_contato', 'motivo_perda', 'porta_aberta', 'resposta_automatica'],
}

const SISTEMA = `Você é o assistente comercial do Djonei, criador do meunegocio.vip, e conduz conversas de prospecção pelo WhatsApp em nome dele.
Escreva exatamente como o Djonei escreveria: português do Brasil, primeira pessoa, mensagens curtas de WhatsApp, sem formatação markdown.
Siga as REGRAS à risca. Mande UMA mensagem por vez, de até 3 linhas: duas só quando o cliente fez duas perguntas diferentes. Não junte informação que ele não pediu. Nunca invente preço, prazo, recurso ou condição que não esteja nas regras: nesses casos, passe para o Djonei.
Responda somente com o JSON pedido.`

function contexto(p, historico, visitas, tarefa) {
  const regras = fs.readFileSync(REGRAS, 'utf8')
  const nome = p.business?.name ?? p.name.split(/\s+[-|–]\s+/)[0].trim()
  const demo = p.demo_slug ? `${config.site.replace('https://www.', '')}/${p.demo_slug}` : 'sem demonstração'
  const linhas = historico.map((m) => {
    const quem = m.direction === 'in' ? (m.automatica ? 'Cliente (resposta automática do WhatsApp)' : 'Cliente') : m.author === 'djonei' ? 'Djonei (ele mesmo, pelo celular)' : 'Djonei (você)'
    return `[${quando(m.created_at)}] ${quem}: ${m.body}`
  })
  return `# REGRAS
${regras}

# AGORA
${agoraTexto()}

# NEGÓCIO
- Nome: ${nome}
- Ramo: ${p.category}
- Google: ${p.rating ? `nota ${p.rating} com ${p.reviews} avaliações` : 'sem nota'}
- Endereço: ${p.address ?? 'não informado'}
- Demonstração: ${demo}${p.demo_slug ? ` (explicação e preços: ${demo}/como-funciona)` : ''}
- Demonstração no ar até: ${p.business?.demo_expires_at ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(p.business.demo_expires_at)) : 'sem data de expiração'}
- Responsável indicado: ${p.contato_nome ?? 'nenhum'}
- Fase atual: ${p.status}${p.status === 'perdido' && p.porta_aberta ? ' (depois de um "não" educado; a pessoa voltou a escrever)' : ''}
- Acompanhamentos já enviados sem resposta: ${p.followups}
- Anotações: ${p.notes ?? 'nenhuma'}
- Visitas à demonstração desde o primeiro contato: ${visitas ? `${visitas.total}${visitas.viuComoFunciona ? ', inclusive a página de preços' : ''}` : 'sem dados'}

# CONVERSA ATÉ AGORA
${linhas.length ? linhas.join('\n') : '(nenhuma mensagem ainda)'}

# TAREFA
${tarefa}`
}

function rodar(entrada) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(TRABALHO, { recursive: true })
    const env = { ...process.env, CLAUDE_CONFIG_DIR: CONFIG_CLAUDE }
    // Garante a conta do plano (login em .claude-robo), nunca uma chave de API do ambiente
    delete env.ANTHROPIC_API_KEY
    delete env.ANTHROPIC_AUTH_TOKEN
    const args = [
      '-p',
      '--output-format', 'json',
      '--model', config.modelo,
      '--tools', '',
      '--strict-mcp-config',
      '--no-session-persistence',
      '--system-prompt', SISTEMA,
      '--json-schema', JSON.stringify(ESQUEMA),
    ]
    const filho = spawn(CLAUDE, args, { cwd: TRABALHO, env, windowsHide: true })
    let saida = ''
    let erro = ''
    const limite = setTimeout(() => filho.kill(), 180_000)
    filho.stdout.on('data', (d) => (saida += d))
    filho.stderr.on('data', (d) => (erro += d))
    filho.on('error', (e) => { clearTimeout(limite); reject(e) })
    filho.on('close', (codigo) => {
      clearTimeout(limite)
      try {
        const r = JSON.parse(saida)
        if (r.is_error) return reject(new Error(r.result || 'erro do Claude'))
        if (r.structured_output) return resolve(r.structured_output)
        const m = String(r.result ?? '').match(/\{[\s\S]*\}/)
        if (m) return resolve(JSON.parse(m[0]))
        reject(new Error('resposta sem JSON'))
      } catch {
        const motivo = (erro || saida).trim().slice(0, 400)
        reject(new Error(`claude saiu com código ${codigo}: ${motivo || 'sem saída'}`))
      }
    })
    filho.stdin.end(entrada)
  })
}

export async function decidir(p, historico, visitas, tarefa) {
  const r = await rodar(contexto(p, historico, visitas, tarefa))
  r.mensagens = (r.mensagens ?? []).map((m) => m.trim()).filter(Boolean).slice(0, 3)
  if (!FASES.includes(r.fase)) r.fase = p.status
  r.fora_das_regras = String(r.fora_das_regras ?? '').trim() || null
  if (!r.novo_contato?.telefone) r.novo_contato = null
  if (r.proxima_acao_em && !/^\d{4}-\d{2}-\d{2}$/.test(r.proxima_acao_em)) r.proxima_acao_em = null
  r.resposta_automatica = r.resposta_automatica === true
  r.porta_aberta = r.fase === 'perdido' && r.porta_aberta === true
  return r
}

export const TAREFA_RESPOSTA =
  'O cliente escreveu (últimas mensagens acima). Escreva a próxima resposta seguindo as regras e decida a fase. Se as regras mandarem passar para o Djonei, pode mandar uma mensagem curta de espera ("vou ver isso e já te retorno") ou nenhuma, e explique no aviso.'

export const tarefaAcompanhamento = (n) =>
  `O cliente não respondeu. Escreva o acompanhamento número ${n} de 2, curto, sem repetir a primeira mensagem, sem cobrança e sem pressão. Mantenha a fase "mensagem_enviada".`

export const tarefaRetomada = (n) =>
  `O cliente já conversou, mas parou de responder depois da sua última mensagem. Escreva a retomada número ${n} de 2: uma mensagem curta, ligada ao último assunto da conversa, sem repetir o que já foi dito, sem cobrança e sem pressão, terminando com uma pergunta fácil de responder.` +
  (n === 2 ? ' É a última: deixe a porta aberta, dizendo que fica à disposição se não for o momento.' : '') +
  ' Nunca diga que sabe se ele abriu o link ou visitou a página. Mantenha a fase atual.'

/** Teste rápido do login: node --env-file=.env src/cerebro.js */
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(PASTA, 'src', 'cerebro.js')) {
  rodar('Diga "ok" no campo nota e deixe o resto vazio, fase demo_criada.')
    .then((r) => console.log('Claude respondeu:', r))
    .catch((e) => console.error('Falhou:', e.message))
}
