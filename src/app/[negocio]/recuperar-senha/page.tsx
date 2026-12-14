'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useTenantHref } from '@/components/business-context'
import { AuthCard, Aviso, BotaoPrincipal, Campo } from '@/components/auth-card'

export default function RecuperarSenhaPage() {
  const href = useTenantHref()
  const [email, setEmail] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro(null)
    const next = href('/nova-senha')
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
    })
    setEnviando(false)
    if (error) {
      setErro(
        error.status === 429
          ? 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.'
          : 'Não foi possível enviar agora. Tente novamente em instantes.'
      )
      return
    }
    // Mesma resposta exista ou não a conta, para não revelar quais e-mails estão cadastrados
    setEnviado(true)
  }

  return (
    <AuthCard titulo="Esqueci a senha" subtitulo="Enviamos um link para você criar uma senha nova.">
      {enviado ? (
        <>
          <Aviso tipo="ok">
            Se houver uma conta com <strong>{email.trim()}</strong>, o link chega em instantes. Confira também a caixa de spam.
          </Aviso>
          <p className="text-sm" style={{ color: 'var(--color-gray)' }}>
            Entrou com o Google? Nesse caso não há senha: é só usar o botão &quot;Entrar com Google&quot;.
          </p>
        </>
      ) : (
        <form onSubmit={enviar} className="flex flex-col gap-4">
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Campo label="E-mail da sua conta" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" />
          <BotaoPrincipal type="submit" carregando={enviando}>Enviar link</BotaoPrincipal>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href={href('/login')} className="font-semibold" style={{ color: 'var(--color-accent)' }}>
          Voltar para o login
        </Link>
      </p>
    </AuthCard>
  )
}
