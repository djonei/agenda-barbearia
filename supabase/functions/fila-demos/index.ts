// Fila do "Gerar demo" da Prospecção, no servidor: uma demo por vez, sem depender da página aberta.
// Quem chama: a página logo depois de pôr um cartão na fila (admin_pedir_demo), a gerar-icone e a gerar-logo quando
// terminam uma geração, e a rotina fila-demos (pg_cron, todo minuto). Não recebe dados nem devolve nada sensível:
// só faz andar a fila que o administrador montou (por isso fica sem verificação de JWT).
// Passos: fila_demo_proxima (marca 'criando'; nula se alguma geração está andando) → admin_criar_demo → nomes de site
// (/api/dominio do site, até 3 livres → admin_salvar_dominios) → gerar-logo, que grava as logos, pede os ícones à
// gerar-icone e, no fim, chama esta função de novo para a próxima. Falha ao criar a demo: imagens_estado = 'erro' e
// imagens_erro = "demo:<motivo>" no cartão.
import { createClient } from 'npm:@supabase/supabase-js@2'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!
const CHAVE_SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SITE = 'https://www.meunegocio.vip'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const servico = createClient(URL_SUPABASE, CHAVE_SERVICO, { auth: { persistSession: false } })

/** Nomes de site da página Como funciona: os 3 primeiros livres no Registro.br. Falha não impede a demo. */
async function completarDominios(businessId: string) {
  const { data: b } = await servico
    .from('businesses')
    .select('name, brand_core, brand_descriptor, category, domain_suggestions')
    .eq('id', businessId)
    .single()
  if (!b || b.domain_suggestions?.length) return
  const q = new URLSearchParams({ marca: b.brand_core || b.name, ramo: b.category ?? '' })
  if (b.brand_descriptor) q.set('complemento', b.brand_descriptor)
  const res = await fetch(`${SITE}/api/dominio?${q}`)
  if (!res.ok) return
  const { livres } = (await res.json()) as { livres?: string[] }
  if (livres?.length) await servico.rpc('admin_salvar_dominios', { p_business: businessId, p_dominios: livres })
}

async function trabalho(prospectId: string) {
  try {
    const { data, error } = await servico.rpc('admin_criar_demo', { p_prospect: prospectId })
    if (error) throw new Error(`demo:${error.message}`)
    const businessId = (data as { business_id: string }).business_id
    await completarDominios(businessId).catch(() => {})
    // A gerar-logo marca o andamento ('logo' → 'icones' → nulo) e chama a próxima da fila no fim
    const res = await fetch(`${URL_SUPABASE}/functions/v1/gerar-logo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CHAVE_SERVICO}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ business_id: businessId }),
    })
    if (!res.ok) {
      const corpo = await res.json().catch(() => ({}))
      await servico
        .from('prospects')
        .update({ imagens_estado: 'erro', imagens_erro: String(corpo?.detalhe ?? corpo?.erro ?? res.status).slice(0, 500) })
        .eq('id', prospectId)
      await proxima()
    }
  } catch (e) {
    await servico
      .from('prospects')
      .update({ imagens_estado: 'erro', imagens_erro: String((e as Error).message ?? e).slice(0, 500) })
      .eq('id', prospectId)
    await proxima()
  }
}

/** Começa a próxima demo da fila, se houver e se nenhuma geração estiver andando. */
async function proxima(): Promise<string | null> {
  const { data: id, error } = await servico.rpc('fila_demo_proxima')
  if (error) throw new Error(error.message)
  if (!id) return null
  EdgeRuntime.waitUntil(trabalho(id as string))
  return id as string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405)
  try {
    const id = await proxima()
    return resposta({ iniciada: !!id }, id ? 202 : 200)
  } catch (e) {
    return resposta({ erro: String((e as Error).message ?? e) }, 500)
  }
})
