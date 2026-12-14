import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import type { Cliente } from '@/lib/clientes'
import { PedirLogin, SemAcesso } from '@/components/admin-plataforma'
import Painel from './painel'

export const metadata: Metadata = {
  title: 'Clientes | meunegocio.vip',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function ClientesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return <PedirLogin titulo="Clientes" voltarPara="/clientes" />

  // A função só responde para o administrador da plataforma
  const { data, error } = await supabase.rpc('admin_clientes')
  if (error) return <SemAcesso email={user.email} voltarPara="/clientes" />

  return <Painel inicial={(data ?? []) as Cliente[]} />
}
