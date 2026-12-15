import { createClient } from '@/lib/supabase/server'
import { getBusiness } from '@/lib/business-server'
import { arquivoIcs, type MeuHorario } from '@/lib/agenda-cliente'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Evento do horário para salvar na agenda do celular (.ics, com lembrete 2 horas antes) */
export async function GET(request: Request, { params }: { params: Promise<{ negocio: string; token: string }> }) {
  const { negocio, token } = await params
  if (!UUID.test(token)) return new Response('Não encontrado', { status: 404 })
  const business = await getBusiness(negocio)
  const supabase = await createClient()
  const { data } = await supabase.rpc('agendamento_por_token', { p_token: token })
  const h = data as MeuHorario | null
  if (!business || !h || h.negocio !== business.slug || h.status !== 'active') return new Response('Não encontrado', { status: 404 })

  const link = new URL(`/${negocio}/meu-horario/${token}`, request.url).toString()
  return new Response(arquivoIcs(h, token, link, business.address), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="agendamento.ics"',
      'Cache-Control': 'no-store',
    },
  })
}
