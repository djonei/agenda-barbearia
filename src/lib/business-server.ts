import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Business } from '@/lib/business'

/** Carrega o negócio pelo slug da URL (uma vez por requisição). */
export const getBusiness = cache(async (slug: string): Promise<Business | null> => {
  const supabase = await createClient()
  const { data } = await supabase.from('businesses').select('*').eq('slug', slug).maybeSingle()
  return (data as Business) ?? null
})
