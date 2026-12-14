import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const PASTA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REGRAS = path.resolve(PASTA, '..', 'docs', 'prospeccao-whatsapp.md')

function obrigatorio(nome) {
  const v = process.env[nome]?.trim()
  if (!v) {
    console.error(`Falta ${nome} no arquivo .env (veja o .env.example).`)
    process.exit(1)
  }
  return v
}

export const config = {
  supabaseUrl: process.env.SUPABASE_URL?.trim() || 'https://ofmfgrwtrpuoihajenia.supabase.co',
  supabaseKey: obrigatorio('SUPABASE_SERVICE_KEY'),
  modo: process.env.MODO?.trim() === 'real' ? 'real' : 'teste',
  limiteDia: Number(process.env.LIMITE_DIA) || 5,
  avisar: (process.env.AVISAR_WHATSAPP ?? '').replace(/\D/g, ''),
  modelo: process.env.CLAUDE_MODELO?.trim() || 'sonnet',
  site: 'https://www.meunegocio.vip',
  /** Espera depois da última mensagem do cliente antes de responder (ele pode mandar várias seguidas). */
  esperaRespostaMs: 20_000,
  /** Intervalo entre primeiras mensagens no modo real (aleatório entre os dois). */
  intervaloPrimeiraMin: [12, 30],
}

export const MOTIVOS_PERDA = ['Não respondeu', 'Sem interesse', 'Achou caro', 'Já usa outro sistema', 'Prefere só o WhatsApp', 'Fechou o negócio']
export const FASES = ['demo_criada', 'mensagem_enviada', 'respondeu', 'reuniao', 'negociando', 'cliente', 'perdido']
