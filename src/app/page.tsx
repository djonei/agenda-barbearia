import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { CONTATO_WHATSAPP, PLANOS, RENEWAL_RATE, SITE_URL, brl, porMes, renovacao } from '@/lib/plans'

const MENSAGEM_CONTATO = 'Olá! Vi o meunegocio.vip e quero saber como fica a agenda online no meu negócio.'

const TITLE = 'meunegocio.vip | Agenda online para barbearias, manicures e salões'
const DESCRIPTION =
  'Seu cliente marca o horário sozinho, pelo celular, a qualquer hora. Site com a sua marca e agenda no painel. Para negócios de Brusque e região.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: SITE_URL, siteName: 'meunegocio.vip', locale: 'pt_BR', type: 'website' },
}

export const viewport: Viewport = { themeColor: '#f7f3ec' }

const whatsappHref = CONTATO_WHATSAPP
  ? `https://wa.me/${CONTATO_WHATSAPP}?text=${encodeURIComponent(MENSAGEM_CONTATO)}`
  : null

const C = {
  paper: '#f7f3ec',
  paper2: '#efe7db',
  ink: '#1d1a16',
  muted: '#655c52',
  line: '#e2d8c9',
  accent: '#b93d0b',
  accentSoft: '#f5e1d3',
  deep: '#1f2a25',
}

const BENEFICIOS = [
  {
    titulo: 'Menos mensagem, mais atendimento',
    texto: 'Acabou o "tem horário amanhã?" às onze da noite. O cliente vê os horários livres e marca sozinho.',
  },
  {
    titulo: 'Nunca dois clientes no mesmo horário',
    texto: 'O horário fica travado no instante em que alguém marca. Não tem como dar encaixe duplo.',
  },
  {
    titulo: 'A agenda inteira no seu celular',
    texto: 'Veja o dia ou a semana, por profissional. Remarque, cancele ou encaixe um cliente que ligou.',
  },
  {
    titulo: 'Folgas e feriados resolvidos',
    texto: 'Bloqueie um horário, uma tarde ou o dia inteiro. O site para de oferecer na hora.',
  },
  {
    titulo: 'Equipe que muda junto com você',
    texto: 'Entrou alguém novo? Adicione em um minuto. Saiu? Desative, e o histórico continua guardado.',
  },
  {
    titulo: 'Com a cara do seu negócio',
    texto: 'Suas cores, seu nome, seus serviços e preços, endereço e WhatsApp. Nada de página genérica.',
  },
]

const PASSOS = [
  {
    titulo: 'A gente monta',
    texto: 'Montamos o site com seus serviços, preços, horários e equipe. Você não precisa entender nada de tecnologia.',
  },
  {
    titulo: 'Você divulga o link',
    texto: 'Na bio do Instagram, no status do WhatsApp, no Google. O cliente abre e marca.',
  },
  {
    titulo: 'Você acompanha pelo celular',
    texto: 'Cada agendamento cai na sua agenda, com nome e contato do cliente.',
  },
]

const EXEMPLOS = [
  {
    href: '/barbearia-modelo',
    tipo: 'Barbearia',
    nome: 'Barbearia Modelo',
    detalhe: 'Tema escuro, 2 barbeiros, corte e barba',
    bg: '#141210',
    fg: '#f5efe6',
    cor: '#b8862f',
  },
  {
    href: '/studio-modelo',
    tipo: 'Manicure',
    nome: 'Studio Modelo',
    detalhe: 'Tema claro, 2 manicures, mão, pé e gel',
    bg: '#fbf4f6',
    fg: '#3a2530',
    cor: '#b4466f',
  },
]

const INCLUSO = [
  'Site com as suas cores e serviços, no endereço www.seunegocio.com.br',
  'Agendamentos ilimitados, 24 horas por dia',
  'Painel de agenda, equipe, serviços e bloqueios',
  'Montagem feita por nós, sem custo extra',
  'Suporte e manutenção durante toda a assinatura',
  'Atendimento direto pelo WhatsApp, aqui de Brusque',
]


const PERGUNTAS = [
  {
    p: 'Meu cliente precisa baixar aplicativo?',
    r: 'Não. Ele abre o link no navegador do celular e marca. Quem quiser pode adicionar o site à tela inicial, como se fosse um app.',
  },
  {
    p: 'Preciso de computador?',
    r: 'Não. Tudo funciona pelo celular, inclusive o painel onde você vê e organiza a agenda.',
  },
  {
    p: 'O cliente precisa criar conta?',
    r: 'Ele entra com a conta Google em um toque, ou com e-mail e senha. Assim você sabe quem marcou e tem o contato para avisar de qualquer mudança.',
  },
  {
    p: 'Posso mudar preços, serviços e horários depois?',
    r: 'Sim, pelo painel e a qualquer momento. A mudança aparece no site na hora.',
  },
  {
    p: 'Como funciona o pagamento?',
    r: `É um pagamento por ano, de acordo com o tamanho da sua equipe. A partir do segundo ano, a renovação anual custa ${Math.round(RENEWAL_RATE * 100)}% do valor do primeiro. Sem mensalidade e sem taxa por agendamento.`,
  },
  {
    p: 'E se a minha equipe crescer?',
    r: 'É só falar com a gente que mudamos o seu plano. Ninguém perde agenda nem histórico.',
  },
  {
    p: 'Já tenho Instagram. Para que um site?',
    r: 'O Instagram mostra o seu trabalho; o site fecha o horário. Um completa o outro: o link do site vai na bio.',
  },
]

export default function Home() {
  return (
    <div style={{ backgroundColor: C.paper, color: C.ink }} className="min-h-dvh">
      <style>{`body{background:${C.paper}} ::selection{background:${C.accentSoft}}`}</style>

      {/* Topo */}
      <header className="max-w-6xl mx-auto px-5 md:px-8 py-5 flex items-center justify-between">
        <Wordmark />
        <nav className="flex items-center gap-5 text-sm">
          <a href="#como-funciona" className="hidden sm:inline hover:underline" style={{ color: C.muted }}>Como funciona</a>
          <a href="#exemplos" className="hidden sm:inline hover:underline" style={{ color: C.muted }}>Exemplos</a>
          <a href="#planos" className="hidden sm:inline hover:underline" style={{ color: C.muted }}>Planos</a>
          {whatsappHref && (
            <a href={whatsappHref} className="rounded-full px-4 py-2 font-semibold" style={{ backgroundColor: C.ink, color: C.paper }}>
              Falar com a gente
            </a>
          )}
        </nav>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-5 md:px-8 pt-8 md:pt-16 pb-16 md:pb-24 grid md:grid-cols-[1.1fr_0.9fr] gap-12 md:gap-10 items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] mb-5" style={{ color: C.accent }}>
            Agenda online · Brusque e região
          </p>
          <h1
            className="text-[2.6rem] leading-[1.05] md:text-[4rem] md:leading-[1.02] mb-6"
            style={{ fontFamily: 'var(--font-playfair), Georgia, serif', fontWeight: 600, letterSpacing: '-0.01em' }}
          >
            Seu cliente marca o horário sozinho.{' '}
            <em style={{ color: C.accent, fontStyle: 'italic' }}>Você só atende.</em>
          </h1>
          <p className="text-base md:text-lg leading-relaxed mb-8 max-w-xl" style={{ color: C.muted }}>
            Um site com a cara do seu negócio, onde o cliente escolhe o profissional, o serviço e o horário pelo
            celular, a qualquer hora, sem ficar esperando resposta no WhatsApp.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="#exemplos"
              className="rounded-full px-6 py-3.5 text-sm font-semibold"
              style={{ backgroundColor: C.accent, color: '#fff' }}
            >
              Ver um exemplo funcionando
            </a>
            {whatsappHref && (
              <a
                href={whatsappHref}
                className="rounded-full px-6 py-3.5 text-sm font-semibold"
                style={{ border: `1.5px solid ${C.ink}`, color: C.ink }}
              >
                Quero no meu negócio
              </a>
            )}
          </div>
          <p className="text-sm mt-8" style={{ color: C.muted }}>
            Para barbearias, manicures, salões, estética e design de sobrancelhas.
          </p>
        </div>

        <PhoneMock />
      </section>

      {/* Benefícios */}
      <section style={{ backgroundColor: C.paper2, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-24">
          <SectionTitle kicker="O que muda no seu dia" title="Menos tempo no celular respondendo. Mais tempo atendendo." />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-10 mt-12">
            {BENEFICIOS.map((b, i) => (
              <div key={b.titulo}>
                <p className="text-sm font-semibold mb-3 tabular-nums" style={{ color: C.accent }}>
                  {String(i + 1).padStart(2, '0')}
                </p>
                <h3 className="text-lg font-semibold mb-2">{b.titulo}</h3>
                <p className="text-sm leading-relaxed" style={{ color: C.muted }}>{b.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-24 scroll-mt-4">
        <SectionTitle kicker="Como funciona" title="Você não precisa mexer em nada para começar." />
        <ol className="grid md:grid-cols-3 gap-6 mt-12">
          {PASSOS.map((p, i) => (
            <li key={p.titulo} className="rounded-2xl p-6" style={{ backgroundColor: '#fff', border: `1px solid ${C.line}` }}>
              <span
                className="inline-flex w-9 h-9 rounded-full items-center justify-center text-sm font-bold mb-5"
                style={{ backgroundColor: C.accentSoft, color: C.accent }}
              >
                {i + 1}
              </span>
              <h3 className="text-lg font-semibold mb-2">{p.titulo}</h3>
              <p className="text-sm leading-relaxed" style={{ color: C.muted }}>{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Exemplos */}
      <section id="exemplos" className="scroll-mt-4" style={{ backgroundColor: C.deep, color: '#f4efe7' }}>
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] mb-4" style={{ color: '#e8a37f' }}>Exemplos</p>
          <h2
            className="text-3xl md:text-5xl leading-tight mb-4 max-w-2xl"
            style={{ fontFamily: 'var(--font-playfair), Georgia, serif', fontWeight: 600 }}
          >
            Abra no celular e marque um horário de teste.
          </h2>
          <p className="text-sm md:text-base mb-12 max-w-xl" style={{ color: '#b9b2a6' }}>
            São sites de exemplo: dá para fazer o caminho inteiro do cliente. Nada é gravado.
          </p>
          <div className="grid md:grid-cols-2 gap-5">
            {EXEMPLOS.map((e) => (
              <Link
                key={e.href}
                href={e.href}
                className="group rounded-2xl p-6 md:p-8 flex flex-col justify-between min-h-[220px] transition-transform hover:-translate-y-1"
                style={{ backgroundColor: e.bg, color: e.fg }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: e.cor }}>{e.tipo}</span>
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: e.cor }} />
                </div>
                <div>
                  <p className="text-2xl md:text-3xl mb-2" style={{ fontFamily: 'var(--font-playfair), Georgia, serif', fontWeight: 600 }}>
                    {e.nome}
                  </p>
                  <p className="text-sm opacity-75 mb-5">{e.detalhe}</p>
                  <span className="text-sm font-semibold" style={{ color: e.cor }}>
                    Abrir exemplo <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Planos */}
      <section id="planos" className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-24 scroll-mt-4">
        <SectionTitle kicker="Planos" title="Um pagamento por ano. Sem mensalidade." />
        <p className="text-sm md:text-base mt-4 max-w-xl" style={{ color: C.muted }}>
          Todos os planos têm tudo. O que muda é quantas pessoas da sua equipe recebem agendamento. A renovação é
          anual e custa {Math.round(RENEWAL_RATE * 100)}% do valor do primeiro ano.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
          {PLANOS.map((p) => (
            <div key={p.equipe} className="rounded-2xl p-6 flex flex-col" style={{ backgroundColor: '#fff', border: `1px solid ${C.line}` }}>
              <p className="text-sm font-semibold mb-5">{p.equipe}</p>
              <p className="mb-1">
                <span className="text-4xl font-semibold tabular-nums" style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}>
                  {brl(p.preco)}
                </span>
                <span className="text-sm ml-1" style={{ color: C.muted }}>/ano</span>
              </p>
              <p className="text-xs" style={{ color: C.muted }}>no 1º ano · equivale a {porMes(p.preco)} por mês</p>
              <p className="text-xs mt-3 mb-6 pt-3" style={{ color: C.muted, borderTop: `1px solid ${C.line}` }}>
                Renovação: <strong style={{ color: C.ink }}>{brl(renovacao(p.preco))}/ano</strong>
                <br />
                equivale a {porMes(renovacao(p.preco))} por mês
              </p>
              {whatsappHref && (
                <a
                  href={`https://wa.me/${CONTATO_WHATSAPP}?text=${encodeURIComponent(`Olá! Tenho interesse no plano para ${p.equipe.toLowerCase()} do meunegocio.vip.`)}`}
                  className="mt-auto rounded-full px-4 py-2.5 text-sm font-semibold text-center"
                  style={{ border: `1.5px solid ${C.ink}`, color: C.ink }}
                >
                  Quero este
                </a>
              )}
            </div>
          ))}
        </div>
        <div className="rounded-2xl p-6 md:p-8 mt-4" style={{ backgroundColor: C.paper2, border: `1px solid ${C.line}` }}>
          <p className="text-sm font-semibold mb-4">Incluso em todos os planos</p>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-3">
            {INCLUSO.map((i) => (
              <li key={i} className="flex gap-2.5 text-sm" style={{ color: C.muted }}>
                <span style={{ color: C.accent }} aria-hidden="true">✓</span>
                {i}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Perguntas */}
      <section className="max-w-3xl mx-auto px-5 md:px-8 py-16 md:py-24">
        <SectionTitle kicker="Perguntas comuns" title="O que costumam perguntar" />
        <div className="mt-10" style={{ borderTop: `1px solid ${C.line}` }}>
          {PERGUNTAS.map((q) => (
            <details key={q.p} className="group py-5" style={{ borderBottom: `1px solid ${C.line}` }}>
              <summary className="flex items-center justify-between gap-4 cursor-pointer list-none font-semibold">
                {q.p}
                <span className="text-xl leading-none transition-transform group-open:rotate-45" style={{ color: C.accent }}>+</span>
              </summary>
              <p className="text-sm leading-relaxed mt-3" style={{ color: C.muted }}>{q.r}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Chamada final */}
      <section className="max-w-6xl mx-auto px-5 md:px-8 pb-20">
        <div className="rounded-3xl px-6 py-12 md:px-14 md:py-16 text-center" style={{ backgroundColor: C.accentSoft }}>
          <h2
            className="text-3xl md:text-5xl leading-tight mb-4"
            style={{ fontFamily: 'var(--font-playfair), Georgia, serif', fontWeight: 600 }}
          >
            Quer ver como fica com o seu nome?
          </h2>
          <p className="text-sm md:text-base max-w-xl mx-auto mb-8" style={{ color: C.muted }}>
            Montamos uma demonstração com a identidade do seu negócio, sem compromisso. Você testa antes de decidir.
          </p>
          {whatsappHref ? (
            <a href={whatsappHref} className="inline-block rounded-full px-7 py-4 text-sm font-semibold" style={{ backgroundColor: C.accent, color: '#fff' }}>
              Pedir minha demonstração
            </a>
          ) : (
            <a href="#exemplos" className="inline-block rounded-full px-7 py-4 text-sm font-semibold" style={{ backgroundColor: C.accent, color: '#fff' }}>
              Ver os exemplos
            </a>
          )}
        </div>
      </section>

      <footer style={{ borderTop: `1px solid ${C.line}` }}>
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row gap-3 items-center justify-between text-xs" style={{ color: C.muted }}>
          <Wordmark small />
          <p>Agenda online para negócios de Brusque e região · Santa Catarina</p>
        </div>
      </footer>
    </div>
  )
}

function Wordmark({ small = false }: { small?: boolean }) {
  return (
    <Link href="/" className={`${small ? 'text-base' : 'text-xl'} font-semibold tracking-tight`} style={{ color: C.ink }}>
      meunegocio<span style={{ color: C.accent }}>.vip</span>
    </Link>
  )
}

function SectionTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="max-w-2xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] mb-4" style={{ color: C.accent }}>{kicker}</p>
      <h2 className="text-3xl md:text-5xl leading-tight" style={{ fontFamily: 'var(--font-playfair), Georgia, serif', fontWeight: 600 }}>
        {title}
      </h2>
    </div>
  )
}

/** Ilustração do fluxo do cliente (HTML puro, sem imagem). */
function PhoneMock() {
  const horarios = ['09:00', '09:30', '10:30', '11:00', '13:30', '14:30', '15:00', '16:30', '17:00']
  const ocupados = new Set(['09:30', '15:00'])
  const escolhido = '14:30'
  const dias = [
    { d: 'Ter', n: 15 },
    { d: 'Qua', n: 16 },
    { d: 'Qui', n: 17 },
    { d: 'Sex', n: 18 },
  ]
  const rose = '#b4466f'

  return (
    <div className="relative mx-auto w-full max-w-[330px]" aria-hidden="true">
      <div
        className="rounded-[2.4rem] p-3"
        style={{ backgroundColor: C.ink, boxShadow: '0 40px 80px -30px rgba(29,26,22,0.45)' }}
      >
        <div className="rounded-[1.9rem] overflow-hidden" style={{ backgroundColor: '#fbf4f6', color: '#3a2530' }}>
          <div className="px-5 pt-6 pb-4" style={{ borderBottom: '1px solid #f0dfe5' }}>
            <p className="text-[10px] uppercase tracking-[0.16em] mb-1" style={{ color: rose }}>Studio de unhas</p>
            <p className="text-lg font-semibold" style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}>Pé e mão</p>
            <p className="text-xs opacity-70">com Juliana · 90 min · R$ 70</p>
          </div>
          <div className="px-5 py-4">
            <div className="grid grid-cols-4 gap-2 mb-4">
              {dias.map((x) => {
                const sel = x.n === 16
                return (
                  <div
                    key={x.n}
                    className="rounded-xl py-2 text-center"
                    style={{ backgroundColor: sel ? rose : '#fff', color: sel ? '#fff' : '#3a2530', border: `1px solid ${sel ? rose : '#f0dfe5'}` }}
                  >
                    <p className="text-[10px] opacity-80">{x.d}</p>
                    <p className="text-sm font-semibold">{x.n}</p>
                  </div>
                )
              })}
            </div>
            <div className="grid grid-cols-3 gap-2 mb-5">
              {horarios.map((h) => {
                const sel = h === escolhido
                const ocupado = ocupados.has(h)
                return (
                  <div
                    key={h}
                    className="rounded-lg py-2 text-center text-xs font-medium"
                    style={{
                      backgroundColor: sel ? rose : '#fff',
                      color: sel ? '#fff' : ocupado ? '#c9b8be' : '#3a2530',
                      border: `1px solid ${sel ? rose : '#f0dfe5'}`,
                      textDecoration: ocupado ? 'line-through' : 'none',
                    }}
                  >
                    {h}
                  </div>
                )
              })}
            </div>
            <div className="rounded-xl py-3 text-center text-sm font-semibold" style={{ backgroundColor: rose, color: '#fff' }}>
              Confirmar agendamento
            </div>
          </div>
        </div>
      </div>

      {/* Notificação do painel */}
      <div
        className="absolute -left-4 sm:-left-14 -bottom-7 rounded-2xl px-4 py-3 flex items-center gap-3"
        style={{ backgroundColor: '#fff', border: `1px solid ${C.line}`, boxShadow: '0 18px 40px -18px rgba(29,26,22,0.35)' }}
      >
        <span className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold" style={{ backgroundColor: C.accentSoft, color: C.accent }}>
          ✓
        </span>
        <div>
          <p className="text-xs font-semibold" style={{ color: C.ink }}>Novo agendamento</p>
          <p className="text-[11px]" style={{ color: C.muted }}>Qua 16 · 14:30 · Pé e mão</p>
        </div>
      </div>
    </div>
  )
}
