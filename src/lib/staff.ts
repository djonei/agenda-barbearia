import type { SupabaseClient } from '@supabase/supabase-js'

export interface StaffMembership {
  business_id: string
  business_slug: string
  role: 'owner' | 'staff'
  barber_id: string | null
}

/** Negócios em que o usuário logado faz parte da equipe (vazio se for cliente ou anônimo). */
export async function getMemberships(supabase: SupabaseClient): Promise<StaffMembership[]> {
  const { data, error } = await supabase.rpc('my_staff_memberships')
  if (error || !data) return []
  return data as StaffMembership[]
}

export async function getMembershipFor(supabase: SupabaseClient, businessId: string): Promise<StaffMembership | null> {
  const list = await getMemberships(supabase)
  return list.find((m) => m.business_id === businessId) ?? null
}
