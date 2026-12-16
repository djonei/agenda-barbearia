import { NextResponse } from 'next/server'
import { ARTIGOS } from '@/conteudo/ajuda'
import { textoDaAjudaParaIA } from '@/lib/ajuda/texto-ia'
import type { Perfil } from '@/lib/ajuda/tipos'

// Texto da Central de Ajuda para o assistente (Edge Function perguntar-ajuda): GET /api/ajuda?perfil=dono|profissional|recepcao
// É o mesmo conteúdo público dos artigos; vem daqui para o assistente estar sempre igual à ajuda publicada.

const PERFIS: Perfil[] = ['dono', 'profissional', 'recepcao']

export function GET(request: Request) {
  const perfil = new URL(request.url).searchParams.get('perfil') as Perfil
  if (!PERFIS.includes(perfil)) return NextResponse.json({ erro: 'perfil' }, { status: 400 })
  return new NextResponse(textoDaAjudaParaIA(ARTIGOS, perfil), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=300' },
  })
}
