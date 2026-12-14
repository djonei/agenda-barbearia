import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import RegistroDeVisitas from '@/components/registro-visitas'
import { C, SERIF, Wordmark } from '@/components/marketing'
import { CONTATO_WHATSAPP, SITE_URL } from '@/lib/plans'

const TITLE = 'Quem faz o meunegocio.vip | Djonei Schlindwein, Brusque/SC'
const DESCRIPTION =
  'Conheça quem está por trás da agenda online do meunegocio.vip: atendimento direto pelo WhatsApp, presencial em Brusque e região, com nota fiscal.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/quem-faz' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/quem-faz`, siteName: 'meunegocio.vip', locale: 'pt_BR', type: 'profile' },
}

export const viewport: Viewport = { themeColor: '#f5f8f5' }

const WHATSAPP = `https://wa.me/${CONTATO_WHATSAPP}?text=${encodeURIComponent('Oi Djonei, vi o site e quero saber mais sobre o sistema de agendamento')}`

/** Exemplos públicos (dados fictícios) para o visitante testar como cliente. */
const EXEMPLOS = [
  { nome: 'barbearia', href: '/barbearia-modelo' },
  { nome: 'estúdio de beleza', href: '/studio-modelo' },
]

/**
 * Depoimentos: só aparecem quando houver clientes reais que autorizaram.
 * Para ativar, preencha a lista e mude MOSTRAR_DEPOIMENTOS para true.
 */
const MOSTRAR_DEPOIMENTOS = false
const DEPOIMENTOS: { texto: string; nome: string; negocio: string }[] = []

const COMPROMISSOS = [
  {
    titulo: 'Suporte direto comigo',
    texto: 'Pelo WhatsApp, sem robô e sem central de atendimento.',
    icone: 'M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5Z',
  },
  {
    titulo: 'Atendimento presencial',
    texto: 'Em Brusque e região. Se precisar, vou até o seu negócio.',
    icone: 'M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  },
  {
    titulo: 'Dados protegidos',
    texto: 'Os dados dos seus clientes são guardados com segurança e tratados conforme a LGPD.',
    icone: 'M12 3 4 6v6c0 4.6 3.4 8.3 8 9 4.6-.7 8-4.4 8-9V6l-8-3Z M9 12l2 2 4-4',
  },
  {
    titulo: 'Empresa formalizada',
    texto: 'Com CNPJ e emissão de nota fiscal.',
    icone: 'M7 3h7l5 5v13H7V3Z M14 3v5h5 M10 13h6 M10 17h6',
  },
]

export default function QuemFazPage() {
  return (
    <div style={{ backgroundColor: C.paper, color: C.ink }} className="min-h-dvh">
      <style>{`body{background:${C.paper}} ::selection{background:${C.accentSoft}}`}</style>
      <RegistroDeVisitas slug={null} />

      <header className="max-w-3xl mx-auto px-5 md:px-8 py-5 flex items-center justify-between">
        <Wordmark />
        <Link href="/" className="text-sm hover:underline" style={{ color: C.muted }}>
          ← Página inicial
        </Link>
      </header>

      <main className="max-w-3xl mx-auto px-5 md:px-8 pb-16">
        {/* 1. Foto e nome */}
        <section className="pt-6 md:pt-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] mb-6" style={{ color: C.accent }}>
            Quem faz
          </p>
          <Image
            src="/djonei-avatar.jpeg"
            alt="Foto de Djonei Schlindwein, criador do meunegocio.vip"
            width={176}
            height={176}
            priority
            className="rounded-full object-cover mx-auto"
            style={{ width: 176, height: 176, border: `4px solid #fff`, boxShadow: '0 10px 30px rgba(24,32,42,0.12)' }}
          />
          <h1 className="text-4xl md:text-5xl mt-6 mb-2" style={{ fontFamily: SERIF, fontWeight: 600 }}>
            Djonei Schlindwein
          </h1>
          <p className="text-sm md:text-base" style={{ color: C.muted }}>
            Criador do meunegocio.vip · Brusque/SC
          </p>
        </section>

        {/* 2. Apresentação */}
        <section className="mt-10 md:mt-12">
          <div className="text-base md:text-lg leading-relaxed space-y-4 max-w-2xl mx-auto" style={{ color: C.ink }}>
            <p>
              Há mais de 10 anos desenvolvo sistemas de automação industrial, onde o sistema não pode parar. Há mais de 5
              anos sou Product Owner na ABC Evo, empresa do grupo ABC Fitness, cuidando de produtos de agendamento e
              operação usados por milhares de academias e milhões de alunos.
            </p>
            <p>
              O meunegocio.vip junta essas duas experiências: uma agenda simples, feita para a rotina de quem atende com
              hora marcada, sem as funções que os sistemas genéricos empurram e ninguém usa.
            </p>
          </div>
        </section>

        {/* 3. Veja antes de pagar */}
        <section className="mt-12 md:mt-16 rounded-3xl p-6 md:p-10" style={{ backgroundColor: C.accentSoft }}>
          <h2 className="text-2xl md:text-3xl mb-5" style={{ fontFamily: SERIF, fontWeight: 600 }}>
            Veja funcionando antes de pagar
          </h2>
          <ul className="space-y-3 text-sm md:text-base mb-7" style={{ color: C.ink }}>
            {[
              'Antes de qualquer pagamento, você recebe uma demonstração com o nome, as cores e os serviços do seu negócio.',
              'A montagem é feita por mim: profissionais, horários e serviços. Você não precisa configurar nada.',
              'Quer testar agora? Abra um site de exemplo, com dados fictícios, e marque um horário como se fosse cliente.',
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col sm:flex-row gap-3">
            {EXEMPLOS.map((e, i) => (
              <Link
                key={e.href}
                href={e.href}
                className="rounded-full px-6 py-3.5 text-sm font-semibold text-center"
                style={i === 0 ? { backgroundColor: C.accent, color: '#fff' } : { border: `1.5px solid ${C.ink}`, color: C.ink }}
              >
                Ver exemplo de {e.nome}
              </Link>
            ))}
          </div>
        </section>

        {MOSTRAR_DEPOIMENTOS && DEPOIMENTOS.length > 0 && (
          <section className="mt-12 md:mt-16">
            <h2 className="text-2xl md:text-3xl mb-6" style={{ fontFamily: SERIF, fontWeight: 600 }}>
              Quem já usa
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {DEPOIMENTOS.map((d) => (
                <figure key={d.nome} className="rounded-2xl p-5" style={{ backgroundColor: '#fff', border: `1px solid ${C.line}` }}>
                  <blockquote className="text-sm leading-relaxed">“{d.texto}”</blockquote>
                  <figcaption className="text-xs mt-3" style={{ color: C.muted }}>
                    {d.nome} · {d.negocio}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* 4. Compromissos */}
        <section className="mt-12 md:mt-16">
          <h2 className="text-2xl md:text-3xl mb-6" style={{ fontFamily: SERIF, fontWeight: 600 }}>
            O que eu garanto
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {COMPROMISSOS.map((c) => (
              <div key={c.titulo} className="flex gap-4 rounded-2xl p-5" style={{ backgroundColor: '#fff', border: `1px solid ${C.line}` }}>
                <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: C.accentSoft }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {c.icone.split(' M').map((d, i) => (
                      <path key={i} d={i === 0 ? d : `M${d}`} />
                    ))}
                  </svg>
                </span>
                <div>
                  <h3 className="text-sm font-semibold mb-1">{c.titulo}</h3>
                  <p className="text-sm leading-relaxed" style={{ color: C.muted }}>{c.texto}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Chamada */}
        <section className="mt-12 md:mt-16 text-center">
          <h2 className="text-2xl md:text-3xl mb-3" style={{ fontFamily: SERIF, fontWeight: 600 }}>
            Vamos conversar?
          </h2>
          <p className="text-sm md:text-base mb-6 max-w-md mx-auto" style={{ color: C.muted }}>
            Me chame no WhatsApp. Quem responde sou eu.
          </p>
          <a
            href={WHATSAPP}
            className="inline-flex items-center gap-2 rounded-full px-7 py-4 text-sm font-semibold"
            style={{ backgroundColor: C.accent, color: '#fff' }}
          >
            Falar comigo no WhatsApp
          </a>
        </section>

        {/* 5. Dados da empresa */}
        <section className="mt-14 pt-6 text-center text-xs leading-relaxed" style={{ borderTop: `1px solid ${C.line}`, color: C.muted }}>
          <p>DEJOTA PRODUCT MANAGEMENT LTDA</p>
          <p>CNPJ 44.232.027/0001-85 · Guabiruba/SC</p>
        </section>
      </main>
    </div>
  )
}
