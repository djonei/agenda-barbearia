import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import RegistroDeVisitas from '@/components/registro-visitas'
import { C, Wordmark } from '@/components/marketing'
import { CONTATO_WHATSAPP, SITE_URL } from '@/lib/plans'

/**
 * Política de privacidade da plataforma (www.meunegocio.vip/privacidade). É o link da tela de login do Google
 * (identidade visual do app no Google Cloud). Cada negócio tem a sua em /<slug>/privacidade.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Política de Privacidade | meunegocio.vip',
  description: 'Política de Privacidade do meunegocio.vip.',
  alternates: { canonical: '/privacidade' },
}

export const viewport: Viewport = { themeColor: '#f5f8f5' }

const WHATSAPP = CONTATO_WHATSAPP ? `https://wa.me/${CONTATO_WHATSAPP}` : null

export default function PrivacidadePlataformaPage() {
  const titulo = { color: C.ink }
  return (
    <div style={{ backgroundColor: C.paper, color: C.ink }} className="min-h-dvh">
      <style>{`body{background:${C.paper}} ::selection{background:${C.accentSoft}}`}</style>
      <RegistroDeVisitas slug={null} />

      <header className="max-w-2xl mx-auto px-5 md:px-8 py-5 flex items-center justify-between">
        <Wordmark />
        <Link href="/" className="text-sm hover:underline" style={{ color: C.muted }}>
          ← Página inicial
        </Link>
      </header>

      <main className="max-w-2xl mx-auto px-5 md:px-8 pt-6 pb-16">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-2" style={titulo}>
          Política de Privacidade
        </h1>
        <p className="text-sm mb-10" style={{ color: C.muted }}>
          Última atualização: dezembro de 2026
        </p>

        <div className="flex flex-col gap-8 text-sm leading-relaxed" style={{ color: C.muted }}>
          <section>
            <h2 className="text-base font-semibold mb-2" style={titulo}>1. Quem somos</h2>
            <p>
              O <strong style={titulo}>meunegocio.vip</strong> opera o sistema de agendamento online disponível em{' '}
              <span style={{ color: C.accent }}>meunegocio.vip</span>. Este documento explica quais dados coletamos,
              como os usamos e como os protegemos.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold mb-2" style={titulo}>2. Dados que coletamos</h2>
            <p className="mb-3">Ao criar uma conta ou fazer login, podemos coletar:</p>
            <ul className="list-disc list-inside flex flex-col gap-1 pl-2">
              <li>Nome completo</li>
              <li>Endereço de e-mail</li>
              <li>Foto de perfil (quando fornecida pela conta Google)</li>
              <li>Histórico de agendamentos realizados na plataforma</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold mb-2" style={titulo}>3. Como usamos seus dados</h2>
            <p className="mb-3">Utilizamos suas informações exclusivamente para:</p>
            <ul className="list-disc list-inside flex flex-col gap-1 pl-2">
              <li>Identificar sua conta e autenticar seu acesso</li>
              <li>Registrar e gerenciar seus agendamentos</li>
              <li>Entrar em contato em caso de alteração ou cancelamento de horário</li>
            </ul>
            <p className="mt-3">
              Não vendemos, alugamos ou compartilhamos seus dados pessoais com terceiros para fins comerciais.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold mb-2" style={titulo}>4. Login com Google</h2>
            <p>
              Quando você opta por entrar com sua conta Google, recebemos apenas as informações que você autoriza:
              nome, e-mail e foto de perfil. Não temos acesso à sua senha do Google nem a outros dados da sua conta.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold mb-2" style={titulo}>5. Armazenamento e segurança</h2>
            <p>
              Seus dados são armazenados de forma segura pelo <strong style={titulo}>Supabase</strong>, plataforma com
              criptografia em trânsito (TLS) e em repouso. O acesso é restrito apenas ao sistema e aos responsáveis
              pelo estabelecimento.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold mb-2" style={titulo}>6. Seus direitos</h2>
            <p className="mb-3">Você pode a qualquer momento:</p>
            <ul className="list-disc list-inside flex flex-col gap-1 pl-2">
              <li>Solicitar acesso aos seus dados</li>
              <li>Pedir a exclusão da sua conta e dados associados</li>
              <li>Revogar o acesso do app à sua conta Google</li>
            </ul>
            <p className="mt-3">
              Para exercer esses direitos, entre em contato
              {WHATSAPP && (
                <>
                  {' '}pelo{' '}
                  <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" style={{ color: C.accent }}>
                    WhatsApp
                  </a>
                </>
              )}
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold mb-2" style={titulo}>7. Alterações nesta política</h2>
            <p>
              Podemos atualizar esta política ocasionalmente. A data no topo desta página indica a versão mais
              recente. Recomendamos revisitá-la periodicamente.
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
