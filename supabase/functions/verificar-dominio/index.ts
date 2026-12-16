// Verifica o domínio escolhido de um cliente (página /clientes → Verificar). Só o administrador da plataforma usa.
// Passos: 1) registrado no Registro.br (RDAP); 2) ligado ao projeto na Vercel (adiciona domínio e www, se faltar);
// 3) apontado para a Vercel (registros A e CNAME). Com os três certos, ativa: custom_domain = domínio, dominio_escolhido = nulo.
// A chave da Vercel fica no segredo VERCEL_TOKEN das Edge Functions (escopo: projeto agenda-barbearia).
// Corpo: { business_id }.
import { createClient } from 'npm:@supabase/supabase-js@2'

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!
const PROJETO = 'agenda-barbearia'
const EQUIPE = 'djoneis-projects'
// Valores clássicos da Vercel, usados se a recomendação da própria Vercel não vier
const IP_PADRAO = '76.76.21.21'
const CNAME_PADRAO = 'cname.vercel-dns.com'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

interface Registro { tipo: string; nome: string; valor: string }

async function vercel(token: string, caminho: string, init?: RequestInit) {
  const sep = caminho.includes('?') ? '&' : '?'
  const res = await fetch(`https://api.vercel.com${caminho}${sep}slug=${EQUIPE}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  const dados = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, dados }
}

/** Respostas de DNS públicas (Google), para conferir o apontamento sem depender da Vercel */
async function dns(nome: string, tipo: 'A' | 'CNAME'): Promise<string[]> {
  try {
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(nome)}&type=${tipo}`)
    const j = await res.json()
    return ((j.Answer ?? []) as { type: number; data: string }[]).map((a) => a.data.replace(/\.$/, '').toLowerCase())
  } catch {
    return []
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405)

  const usuario = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: admin } = await usuario.rpc('sou_admin_da_plataforma')
  if (admin !== true) return resposta({ erro: 'acesso_negado' }, 403)

  const { business_id } = await req.json().catch(() => ({}))
  if (!business_id) return resposta({ erro: 'dados' }, 400)

  const servico = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: b } = await servico.from('businesses').select('id, dominio_escolhido').eq('id', business_id).maybeSingle()
  if (!b) return resposta({ erro: 'negocio_inexistente' }, 404)
  const dominio = (b.dominio_escolhido as string | null)?.toLowerCase()
  if (!dominio) return resposta({ erro: 'sem_dominio' }, 400)
  const www = `www.${dominio}`

  // 1) Registrado no Registro.br (RDAP: 200 = existe, 404 = livre)
  let registrado: boolean | null = null
  try {
    const r = await fetch(`https://rdap.registro.br/domain/${dominio}`)
    registrado = r.status === 200 ? true : r.status === 404 ? false : null
  } catch {
    registrado = null
  }

  // 2) Ligado ao projeto na Vercel (adiciona o domínio e o www; "já existe no projeto" conta como feito)
  const token = Deno.env.get('VERCEL_TOKEN')
  let vercelOk = false
  let vercelErro: string | null = null
  const verificacoes: Registro[] = []
  let ip = IP_PADRAO
  let cname = CNAME_PADRAO
  let configOk: boolean | null = null
  if (!token) {
    vercelErro = 'sem_chave'
  } else {
    for (const nome of [dominio, www]) {
      const atual = await vercel(token, `/v9/projects/${PROJETO}/domains/${nome}`)
      if (!atual.ok) {
        const novo = await vercel(token, `/v10/projects/${PROJETO}/domains`, { method: 'POST', body: JSON.stringify({ name: nome }) })
        if (!novo.ok && novo.dados?.error?.code !== 'domain_already_in_use') {
          vercelErro = novo.dados?.error?.message ?? `vercel ${novo.status}`
        }
      }
      const depois = await vercel(token, `/v9/projects/${PROJETO}/domains/${nome}`)
      if (depois.ok && depois.dados?.verified === false && Array.isArray(depois.dados?.verification)) {
        // Domínio já usado em outra conta da Vercel: ela pede um TXT para provar que é seu
        for (const v of depois.dados.verification as { type: string; domain: string; value: string }[]) {
          verificacoes.push({ tipo: v.type, nome: v.domain.replace(new RegExp(`\\.?${dominio.replace(/\./g, '\\.')}$`), '') || '@', valor: v.value })
        }
      }
    }
    vercelOk = !vercelErro

    // Valores recomendados pela Vercel para este domínio (se a chave tiver acesso)
    const cfg = await vercel(token, `/v6/domains/${dominio}/config`)
    if (cfg.ok) {
      configOk = cfg.dados?.misconfigured === false
      const ips = cfg.dados?.recommendedIPv4 as { rank: number; value: string[] }[] | undefined
      const cnames = cfg.dados?.recommendedCNAME as { rank: number; value: string }[] | undefined
      const ip1 = ips?.find((x) => x.rank === 1)?.value?.[0]
      const cn1 = cnames?.find((x) => x.rank === 1)?.value
      if (ip1) ip = ip1
      if (cn1) cname = cn1.replace(/\.$/, '')
    }
  }

  // 3) Apontado: o domínio responde com o IP da Vercel e o www aponta para a Vercel
  const [aRaiz, cnameWww, aWww] = await Promise.all([dns(dominio, 'A'), dns(www, 'CNAME'), dns(www, 'A')])
  const raizOk = aRaiz.includes(ip) || aRaiz.includes(IP_PADRAO)
  const wwwOk = cnameWww.some((c) => c.endsWith('vercel-dns.com') || c === cname) || aWww.includes(ip) || aWww.includes(IP_PADRAO)
  const apontado = configOk === true || (raizOk && wwwOk)

  const registros: Registro[] = [
    { tipo: 'A', nome: '', valor: ip },
    { tipo: 'CNAME', nome: 'www', valor: cname },
    ...verificacoes,
  ]

  // Tudo certo: o domínio passa a valer (roteamento, QR code e links)
  let ativo = false
  if (registrado === true && vercelOk && apontado && verificacoes.length === 0) {
    const { error } = await usuario.rpc('admin_ativar_dominio', { p_business: b.id })
    if (error) return resposta({ erro: 'ativar', detalhe: error.message }, 500)
    ativo = true
  }

  return resposta({ dominio, registrado, vercel: { ok: vercelOk, erro: vercelErro }, apontado, registros, ativo })
})
