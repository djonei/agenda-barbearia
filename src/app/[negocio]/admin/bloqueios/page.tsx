import { redirect } from 'next/navigation'
import { tenantPath } from '@/lib/business'

/** Endereço antigo: a tela agora se chama Ausências. */
export default async function BloqueiosAntigo({ params }: { params: Promise<{ negocio: string }> }) {
  const { negocio } = await params
  redirect(tenantPath(negocio, '/admin/ausencias'))
}
