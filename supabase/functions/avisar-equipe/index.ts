// Envia notificação push para a equipe quando o cliente agenda, cancela ou remarca.
// Chamada pelo gatilho private.avisar_equipe (pg_net) com o cabeçalho x-segredo.
// Quem recebe segue as preferências de cada pessoa (Agenda → Avisos → Configurar): de quem e quais avisos.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
function quando(data: string, inicio: string) {
  const d = new Date(`${data}T12:00:00`)
  const [, m, dia] = data.split('-')
  return `${DIAS[d.getDay()]} ${dia}/${m} às ${inicio.slice(0, 5)}`
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok')
  const segredo = req.headers.get('x-segredo') ?? ''
  const { id, evento } = await req.json().catch(() => ({}))
  if (!id || !['novo', 'cancelado', 'remarcado'].includes(evento)) return new Response('ignorado', { status: 400 })

  const { data: d, error } = await supabase.rpc('dados_aviso_equipe', { p_appointment: id, p_segredo: segredo, p_evento: evento })
  if (error || !d) return new Response('sem dados', { status: error ? 403 : 404 })
  if (!d.inscricoes?.length) return new Response('ninguém inscrito')

  webpush.setVapidDetails('mailto:naoresponda@meunegocio.vip', d.vapid_publica, d.vapid_privada)

  const q = quando(d.data, d.inicio)
  const titulo = evento === 'novo' ? 'Novo agendamento' : evento === 'cancelado' ? 'Agendamento cancelado' : 'Agendamento remarcado'
  const corpo =
    evento === 'novo'
      ? `${d.cliente} · ${d.servico ?? 'serviço'} · ${q} com ${d.profissional}`
      : evento === 'cancelado'
        ? `${d.cliente} cancelou ${d.servico ?? 'o horário'} de ${q} (${d.profissional})`
        : `${d.cliente} remarcou para ${q} (${d.profissional})`
  // Caminho relativo: o aparelho abre no mesmo endereço em que ativou os avisos (domínio próprio ou meunegocio.vip)
  const payload = JSON.stringify({ titulo, corpo, url: `/${d.negocio}/admin/agenda?data=${d.data}&ag=${id}`, tag: `${id}-${evento}` })

  const mortas: string[] = []
  await Promise.all(
    d.inscricoes.map(async (s: { id: string; endpoint: string; p256dh: string; auth: string }) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 })
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) mortas.push(s.id) // aparelho desinscrito
      }
    })
  )
  if (mortas.length) await supabase.rpc('remover_inscricoes_push', { p_ids: mortas, p_segredo: segredo })
  return new Response(JSON.stringify({ enviados: d.inscricoes.length - mortas.length, removidos: mortas.length }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
