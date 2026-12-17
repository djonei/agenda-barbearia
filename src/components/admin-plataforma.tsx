import Link from 'next/link'
import { BotaoTema } from '@/components/tema-painel'

/** Telas internas da plataforma (só o administrador): avisos de acesso e menu. */

export function AvisoAdmin({ titulo, texto, acao }: { titulo: string; texto: string; acao?: React.ReactNode }) {
  return (
    <main className="tema-plataforma min-h-dvh flex items-center justify-center px-6" style={{ backgroundColor: 'var(--pl-fundo, #f6f4f0)', color: 'var(--color-stone-900, #1c1917)' }}>
      <div className="max-w-sm w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-stone-200">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 mb-2">meunegocio.vip</p>
        <h1 className="text-2xl font-semibold mb-2">{titulo}</h1>
        <p className="text-sm text-stone-600 mb-6">{texto}</p>
        {acao}
      </div>
    </main>
  )
}

/** Sem login: botão do Google voltando para a mesma tela. */
export function PedirLogin({ titulo, voltarPara }: { titulo: string; voltarPara: string }) {
  return (
    <AvisoAdmin
      titulo={titulo}
      texto="Área restrita. Entre com a sua conta Google para continuar."
      acao={
        <a href={`/auth/google?next=${voltarPara}`} className="inline-block w-full rounded-full bg-stone-900 px-6 py-3 text-sm font-semibold text-white">
          Entrar com Google
        </a>
      }
    />
  )
}

/** Logado com uma conta sem acesso: deixa trocar de conta. */
export function SemAcesso({ email, voltarPara }: { email: string | undefined; voltarPara: string }) {
  return (
    <AvisoAdmin
      titulo="Acesso restrito"
      texto={`A conta ${email ?? ''} não tem acesso a esta área.`}
      acao={
        <a
          href={`/auth/sair?next=${encodeURIComponent(`/auth/google?next=${voltarPara}`)}`}
          className="inline-block w-full rounded-full bg-stone-900 px-6 py-3 text-sm font-semibold text-white"
        >
          Entrar com outra conta
        </a>
      }
    />
  )
}

export function MenuAdmin({ atual }: { atual: 'prospeccao' | 'clientes' }) {
  const itens = [
    { id: 'prospeccao', label: 'Prospecção', href: '/prospeccao' },
    { id: 'clientes', label: 'Clientes', href: '/clientes' },
  ] as const
  return (
    <nav className="flex items-end gap-5 text-sm">
      {itens.map((i) => (
        <Link
          key={i.id}
          href={i.href}
          aria-current={atual === i.id ? 'page' : undefined}
          className={`-mb-px border-b-2 px-0.5 pb-2.5 pt-1 font-semibold ${atual === i.id ? 'border-stone-900 text-stone-900' : 'border-transparent text-stone-500 hover:text-stone-900'}`}
        >
          {i.label}
        </Link>
      ))}
      <BotaoTema className="mb-1.5 rounded-full px-2 py-1 text-stone-500 hover:text-stone-900" />
    </nav>
  )
}
