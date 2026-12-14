'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useBusiness, useTenantHref } from '@/components/business-context'
import { AuthCard, Aviso, BotaoPrincipal, Campo } from '@/components/auth-card'

export default function NovaSenhaPage() {
  const business = useBusiness()
  const href = useTenantHref()
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [semSessao, setSemSessao] = useState(false)

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    if (senha.length < 8) return setErro('Use pelo menos 8 caracteres.')
    if (senha !== confirmacao) return setErro('As duas senhas não são iguais.')

    setSalvando(true)
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setSalvando(false)
      setSemSessao(true)
      return
    }
    const { error } = await supabase.auth.updateUser({ password: senha })
    if (error) {
      setSalvando(false)
      setErro(
        error.code === 'same_password'
          ? 'A senha nova precisa ser diferente da anterior.'
          : error.code === 'weak_password'
            ? 'Senha fraca. Misture letras e números.'
            : 'Não foi possível salvar. Tente novamente.'
      )
      return
    }
    // Equipe do negócio vai ao painel; cliente volta para o site
    const { data: staff } = await supabase.from('business_staff').select('id').eq('business_id', business.id).limit(1)
    window.location.href = staff?.length ? href('/admin/agenda') : href()
  }

  if (semSessao) {
    return (
      <AuthCard titulo="Link expirado">
        <Aviso tipo="erro">O link para criar a senha expirou ou já foi usado. Peça um novo.</Aviso>
        <Link
          href={href('/recuperar-senha')}
          className="block w-full rounded-xl py-3 text-center text-sm font-semibold"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          Pedir novo link
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard titulo="Nova senha" subtitulo="Escolha a senha que você vai usar para entrar.">
      <form onSubmit={salvar} className="flex flex-col gap-4">
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <Campo label="Nova senha" type="password" required autoComplete="new-password" minLength={8} value={senha} onChange={(e) => setSenha(e.target.value)} />
        <Campo label="Repita a senha" type="password" required autoComplete="new-password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} />
        <BotaoPrincipal type="submit" carregando={salvando}>Salvar senha</BotaoPrincipal>
      </form>
    </AuthCard>
  )
}
