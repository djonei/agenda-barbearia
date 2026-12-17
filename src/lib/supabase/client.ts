import { createBrowserClient } from '@supabase/ssr'

/** Painel de demonstração aberto para visitante: as leituras passam, as gravações são recusadas aqui mesmo. */
let somenteLeitura = false
export const EVENTO_DEMO_BLOQUEADO = 'painel-demo-bloqueado'
export const MSG_DEMO_BLOQUEADO = 'Demonstração: nada do que você mudar é salvo.'

export function definirSomenteLeitura(v: boolean) {
  somenteLeitura = v
}

/** Funções do banco que só leem (chamadas por POST, como toda função) */
const RPC_DE_LEITURA = /\/rest\/v1\/rpc\/(clientes_do_negocio|historico_cliente|historico_config|relatorio_negocio|get_busy_ranges|agenda_da_equipe|my_staff_memberships|painel_visitante)\b/

const fetchDoPainel: typeof fetch = (input, init) => {
  if (somenteLeitura) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const metodo = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const leitura = metodo === 'GET' || metodo === 'HEAD' || RPC_DE_LEITURA.test(url) || url.includes('/auth/v1/')
    if (!leitura) {
      window.dispatchEvent(new Event(EVENTO_DEMO_BLOQUEADO))
      return Promise.resolve(new Response(JSON.stringify({ message: MSG_DEMO_BLOQUEADO, code: 'demo', details: null, hint: null }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }))
    }
  }
  return fetch(input, init)
}

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: fetchDoPainel } }
  )
}
