import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import BuscaDominio from '@/components/busca-dominio'
import { createClient } from '@/lib/supabase/server'
import { getBusiness } from '@/lib/business-server'
import { tenantPath } from '@/lib/business'
import BrandLogo from '@/components/brand-logo'
import { QuemFazCartao } from '@/components/marketing'
import {
  PLANOS, RENEWAL_RATE, SITE_URL, brl, planoPara, renovacao, whatsappLink,
} from '@/lib/plans'

export async function generateMetadata({ params }: { params: Promise<{ negocio: string }> }): Promise<Metadata> {
  const { negocio } = await params
  const b = await getBusiness(negocio)
  return { title: b ? `Como funciona o site da ${b.name}` : 'Como funciona' }
}

const PAINEL = [
  {
    titulo: 'Agenda',
    texto: 'Todos os horários marcados, por dia ou pela semana, separados por profissional.',
    itens: ['Veja nome, serviço e telefone de cada cliente', 'Marque um cliente que ligou ou chegou sem horário', 'Remarque ou cancele em poucos toques', 'Cliente faltou? Marque a falta e o horário fica livre para um encaixe'],
  },
  {
    titulo: 'Serviços',
    texto: 'O que você oferece, quanto tempo leva e quanto custa.',
    itens: ['Crie, edite e defina o preço e a duração', 'Cada profissional pode ter os próprios serviços e preços', 'Tempo de preparo entre um atendimento e outro', 'O cliente pode marcar mais de um serviço de uma vez'],
  },
  {
    titulo: 'Equipe',
    texto: 'Quem atende no seu negócio.',
    itens: ['Adicione alguém novo em um minuto', 'Dê acesso ao painel pelo e-mail da pessoa, Gmail ou outro', 'Acesso para a recepção, sem aparecer no site', 'Desative quem saiu, sem perder o histórico'],
  },
  {
    titulo: 'Horários',
    texto: 'Quando cada profissional atende.',
    itens: ['Manhã e tarde separadas, dia a dia', 'Intervalo entre horários do jeito que você trabalha', 'Foto de cada profissional'],
  },
  {
    titulo: 'Ausências',
    texto: 'Folgas, feriados, consultas, viagens.',
    itens: ['Marque o dia inteiro ou só um período', 'Vale para um ou vários dias seguidos', 'O site para de oferecer esses horários na hora', 'Aviso de feriado chegando, para fechar o dia com um toque'],
  },
  {
    titulo: 'Clientes',
    texto: 'A lista se monta sozinha a partir da agenda.',
    itens: ['Histórico de visitas de cada cliente', 'Mostra quem está atrasado ou sumido', 'Botão para chamar no WhatsApp com a mensagem pronta'],
  },
  {
    titulo: 'Relatórios',
    texto: 'Quanto entrou no período, sem planilha.',
    itens: ['Faturamento por período e por profissional', 'Comissão de cada profissional já calculada', 'Cada profissional vê só os próprios números'],
  },
  {
    titulo: 'Avisos e regras',
    texto: 'Você fica sabendo na hora e decide como os clientes marcam.',
    itens: ['Aviso no celular quando um cliente marca, remarca ou cancela', 'Antecedência mínima e até quantos dias à frente dá para marcar', 'Até quando o cliente pode cancelar'],
  },
]

const DIA_A_DIA = [
  { quando: 'Ao abrir o negócio', oque: 'Você abre a Agenda no celular e vê quem vem hoje, com qual serviço e com quem.' },
  { quando: 'Cliente ligou ou mandou mensagem', oque: 'Você marca o horário pelo painel em segundos. Ele entra na mesma agenda do site.' },
  { quando: 'Vai folgar ou é feriado', oque: 'Você marca uma ausência. Ninguém consegue agendar naquele período.' },
  { quando: 'Mudou um preço ou criou serviço novo', oque: 'Você ajusta em Serviços e o site já mostra o novo valor.' },
  { quando: 'Entrou alguém na equipe', oque: 'Você adiciona a pessoa em Equipe e ela já aparece para os clientes.' },
  { quando: 'Cliente faltou', oque: 'Você marca a falta e o horário fica livre para um encaixe.' },
  { quando: 'Cliente precisa mudar o horário', oque: 'Ele mesmo remarca ou cancela pelo link que recebeu ao agendar, dentro das regras que você definiu, e você recebe o aviso.' },
  { quando: 'Cliente sumiu', oque: 'A lista de Clientes mostra quem não volta há tempo, e você chama no WhatsApp com um toque.' },
  { quando: 'Fim do mês', oque: 'Você abre Relatórios e vê quanto cada profissional faturou e a comissão de cada um.' },
]

const INCLUSO = [
  'Montagem do site com seus serviços, preços, equipe e horários',
  'Suporte pelo WhatsApp, com atendimento aqui de Brusque',
  'Manutenção, atualizações e melhorias do sistema',
  'Hospedagem e certificado de segurança (cadeado no navegador)',
  'Agendamentos ilimitados, sem taxa por cliente',
  'Endereço com o nome do seu negócio (www.seunegocio.com.br)',
]

const PERGUNTAS = [
  { p: 'Meu cliente precisa baixar aplicativo?', r: 'Não. Ele abre o link no celular e marca. Quem quiser pode adicionar o site à tela inicial, como um app, com o ícone do seu negócio.' },
  { p: 'Preciso de computador?', r: 'Não. O site e o painel de gestão funcionam no celular.' },
  { p: 'O cliente precisa criar conta para agendar?', r: 'Não. Ele escolhe o horário e informa só o nome e o telefone. Se você preferir, pode pedir que ele entre com a conta Google ou com e-mail e senha: aí ele também vê e cancela os próprios horários pelo site. Você escolhe isso no painel.' },
  { p: 'E o cliente que não se dá bem com tecnologia?', r: 'Ele continua marcando como hoje, por ligação ou WhatsApp. Você lança o horário no painel em poucos toques, só com o nome dele. O horário fica reservado e sai do site na hora, então ninguém marca por cima e toda a sua agenda fica num lugar só.' },
  { p: 'Posso mudar tudo depois?', r: 'Sim. Serviços, preços, horários, equipe e ausências ficam no seu painel, e você muda quando quiser.' },
  { p: 'Já tenho logo e fotos. Dá para usar?', r: 'Sim. As logos desta página foram criadas para quem ainda não tem. Se você já tem a sua, envia pelo painel e troca quando quiser. Fotos do seu espaço a gente coloca no site.' },
  { p: 'Preciso entender de tecnologia?', r: 'Não. A gente coloca o site no ar, cuida do endereço e da manutenção. Você só usa a agenda.' },
  { p: 'E se a equipe crescer?', r: 'Você muda de plano. Nada se perde: agenda, clientes e histórico continuam lá.' },
]

export default async function ComoFuncionaPage({ params }: { params: Promise<{ negocio: string }> }) {
  const { negocio } = await params
  const b = await getBusiness(negocio)
  // Página comercial: só existe nas demonstrações, nunca no site de um cliente ativo.
  if (!b || b.status !== 'demo') notFound()

  const supabase = await createClient()
  const { count } = await supabase
    .from('barbers')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', b.id)
    .eq('active', true)
  const equipe = Math.max(count ?? 1, 1)
  const indicado = planoPara(equipe)

  const siteUrl = `${SITE_URL}/${b.slug}`
  const siteLabel = siteUrl.replace(/^https?:\/\//, '')
  const qrSvg = await QRCode.toString(siteUrl, { type: 'svg', margin: 1, color: { dark: '#111111', light: '#ffffff' } })
  const dominios = b.domain_suggestions ?? []
  const opcoes = b.logo_options ?? []
  const renov = Math.round(RENEWAL_RATE * 100)
  const home = tenantPath(b.slug)
  const contato = whatsappLink(`Olá! Vi a demonstração do site da ${b.name} no meunegocio.vip e quero saber mais.`)
  const label = b.staff_label_plural.toLowerCase()

  return (
    <main className="min-h-dvh">
      {/* Abertura */}
      <section className="max-w-5xl mx-auto px-5 pt-10 md:pt-16 pb-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-4" style={{ color: 'var(--color-primary)' }}>
          Feito para {b.name}
        </p>
        <h1 className="text-4xl md:text-6xl leading-[1.05] mb-5 max-w-3xl" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Seu site de agendamento, pronto para usar.
        </h1>
        <p className="text-base md:text-lg max-w-2xl mb-8" style={{ color: 'var(--color-gray)' }}>
          Seus clientes escolhem o profissional, o serviço e o horário pelo celular, a qualquer hora. Você acompanha tudo
          num painel simples. Aqui explicamos como funciona, quanto custa e o que já está incluso.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={home} className="rounded-full px-6 py-3 text-sm font-semibold" style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
            Testar o site como cliente
          </Link>
          <a href={contato} className="rounded-full px-6 py-3 text-sm font-semibold" style={{ border: '1.5px solid var(--color-text)', color: 'var(--color-text)' }}>
            Falar no WhatsApp
          </a>
        </div>
      </section>

      {/* Marca */}
      <Section kicker="Sua marca" title="Duas opções de logo, criadas para você">
        <p className="text-sm md:text-base max-w-2xl mb-8" style={{ color: 'var(--color-gray)' }}>
          Muitos negócios ainda não têm logo, então criamos duas opções com o nome e as cores da {b.name}. Você escolhe a
          que preferir. O fundo do site também foi desenhado com símbolos do seu ramo. Já tem logo ou fotos do espaço? Usamos
          as suas.
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          {opcoes.length > 0
            ? opcoes.map((src, i) => (
                <div key={src} className="rounded-2xl p-6 md:p-8 flex flex-col" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] mb-6" style={{ color: 'var(--color-gray)' }}>
                    Opção {i + 1}
                    {b.logo_url === src && <span style={{ color: 'var(--color-primary)' }}> · no site agora</span>}
                  </p>
                  <div className="flex-1 flex items-center justify-center min-h-[180px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`Logo opção ${i + 1} da ${b.name}`} className="max-h-[220px] w-auto max-w-full object-contain" />
                  </div>
                </div>
              ))
            : ([1, 2] as const).map((v) => (
                <div key={v} className="rounded-2xl p-6 md:p-8 flex flex-col" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] mb-8" style={{ color: 'var(--color-gray)' }}>
                    Opção {v} · {v === 1 ? 'Selo' : 'Assinatura'}
                    {!b.logo_url && b.logo_variant === v && <span style={{ color: 'var(--color-primary)' }}> · no site agora</span>}
                  </p>
                  <div className="flex-1 flex items-center justify-center min-h-[150px] overflow-hidden">
                    <BrandLogo business={b} variant={v} size="lg" align="center" />
                  </div>
                </div>
              ))}
        </div>
      </Section>

      {/* Cliente */}
      <Section kicker="Para o seu cliente" title="Marcar horário leva menos de um minuto">
        <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ['Abre o seu link', 'Pelo Instagram, pelo WhatsApp, pelo Google ou pelo QR code no balcão.'],
            [`Escolhe com quem`, `Vê os ${label}, os serviços de cada um e os preços.`],
            ['Escolhe dia e horário', 'Só aparecem horários livres. Nunca dá dois clientes no mesmo horário.'],
            ['Confirma', 'Informa o nome e o telefone, e pronto. Recebe um link para ver, remarcar ou cancelar, e o horário já aparece na sua agenda.'],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-2xl p-5" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
              <Num n={i + 1} />
              <p className="font-semibold mt-4 mb-1.5" style={{ color: 'var(--color-text)' }}>{t}</p>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--color-gray)' }}>{d}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Painel */}
      <Section kicker="Para você" title="O painel de gestão">
        <p className="text-sm md:text-base max-w-2xl mb-8" style={{ color: 'var(--color-gray)' }}>
          Você entra no painel pelo próprio site, com a conta Google em um toque ou com o seu e-mail e uma senha que você
          cria. Se esquecer a senha, recebe um link para criar outra. Funciona no celular, e quem é da equipe pode ter
          acesso também.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PAINEL.map((m) => (
            <div key={m.titulo} className="rounded-2xl p-5" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
              <p className="text-lg font-semibold mb-1" style={{ color: 'var(--color-text)' }}>{m.titulo}</p>
              <p className="text-sm mb-3" style={{ color: 'var(--color-gray)' }}>{m.texto}</p>
              <ul className="flex flex-col gap-1.5">
                {m.itens.map((i) => (
                  <li key={i} className="flex gap-2 text-sm" style={{ color: 'var(--color-text)' }}>
                    <Check />
                    {i}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {/* Painel da demonstração aberto sem login, só para ver */}
        <div className="mt-6">
          <Link
            href={tenantPath(b.slug, '/admin/agenda')}
            className="inline-block rounded-full px-6 py-3 text-sm font-semibold"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            Ver o painel
          </Link>
        </div>
      </Section>

      {/* Dia a dia */}
      <Section kicker="No dia a dia" title="Como fica a sua rotina">
        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--color-border)' }}>
          {DIA_A_DIA.map((d, i) => (
            <div
              key={d.quando}
              className="grid md:grid-cols-[260px_1fr] gap-1 md:gap-6 px-5 py-4"
              style={{ backgroundColor: 'var(--color-surface)', borderTop: i ? '1px solid var(--color-border)' : undefined }}
            >
              <p className="text-sm font-semibold" style={{ color: 'var(--color-primary)' }}>{d.quando}</p>
              <p className="text-sm" style={{ color: 'var(--color-text)' }}>{d.oque}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Endereço */}
      <Section kicker="Seu endereço" title="O site com o nome do seu negócio">
        <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4">
          <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            {dominios.length > 0 ? (
              <>
                <p className="text-sm mb-4" style={{ color: 'var(--color-gray)' }}>
                  Separamos estes nomes para o seu site. É só escolher um:
                </p>
                <ul className="flex flex-col gap-2.5 mb-4">
                  {dominios.map((d) => (
                    <li key={d} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl px-4 py-3" style={{ backgroundColor: 'var(--color-surface-2)' }}>
                      <div className="min-w-0">
                        <p className="font-semibold [overflow-wrap:anywhere]" style={{ color: 'var(--color-text)' }}>
                          www.<wbr />{d.split('.')[0]}<wbr />.{d.split('.').slice(1).join('.')}
                        </p>
                        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-primary)' }}>disponível</p>
                      </div>
                      <a
                        href={whatsappLink(`Olá! Sou da ${b.name} e quero o endereço www.${d} para o meu site.`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                        style={{ border: '1.5px solid var(--color-primary)', color: 'var(--color-primary)' }}
                      >
                        Quero este nome
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm leading-relaxed" style={{ color: 'var(--color-gray)' }}>
                Você escolhe um nome para o seu site, como www.seunegocio.com.br.
              </p>
            )}
            <BuscaDominio negocio={b.name} ramo={b.category} />
          </div>
          <div className="rounded-2xl p-6 flex flex-col gap-4" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            <p className="font-semibold" style={{ color: 'var(--color-text)' }}>Você escolhe, a gente cuida do resto.</p>
            <ul className="flex flex-col gap-2.5">
              {['Não precisa cadastrar nada', 'Não tem custo extra: já está no plano', 'O nome fica reservado para o seu negócio enquanto durar a assinatura'].map((t) => (
                <li key={t} className="flex gap-2 text-sm" style={{ color: 'var(--color-text)' }}><Check />{t}</li>
              ))}
            </ul>
            <p className="text-xs leading-relaxed mt-auto" style={{ color: 'var(--color-gray)' }}>
              Até o seu nome ficar pronto, o site já funciona em <span className="font-semibold">{siteLabel.replace(/\/.*/, '')}<wbr />{siteLabel.slice(siteLabel.indexOf('/'))}</span>
            </p>
          </div>
        </div>
      </Section>

      {/* Divulgação */}
      <Section kicker="Divulgação" title="Onde colocar o seu link">
        <div className="grid md:grid-cols-[auto_1fr] gap-6 items-center rounded-2xl p-6" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          <div className="w-40 h-40 rounded-xl overflow-hidden p-2 bg-white mx-auto" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <div>
            <p className="text-sm mb-4" style={{ color: 'var(--color-gray)' }}>
              No painel do seu negócio, em <strong style={{ color: 'var(--color-text)' }}>Meu site</strong>, você baixa o QR
              code do seu site. Imprima e cole no balcão, no espelho ou no cartão de visita: o cliente aponta a câmera e já
              marca o próximo horário.
            </p>
            <ul className="grid sm:grid-cols-2 gap-2">
              {['Link na bio do Instagram', 'Resposta automática do WhatsApp Business', 'Botão de agendamento no perfil do Google', 'Status e grupos do WhatsApp'].map((i) => (
                <li key={i} className="flex gap-2 text-sm" style={{ color: 'var(--color-text)' }}>
                  <Check />
                  {i}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* Valores */}
      <Section kicker="Investimento" title="Um pagamento por ano, sem mensalidade">
        <div className="rounded-2xl p-6 md:p-8 mb-4" style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] mb-3 opacity-80">Indicado para a {b.name}</p>
          <div className="grid md:grid-cols-3 gap-6 md:items-end">
            <div>
              <p className="text-sm opacity-90 mb-1">Plano {indicado.equipe.toLowerCase()}</p>
              <p className="text-5xl font-semibold tabular-nums" style={{ fontFamily: 'var(--font-heading)' }}>{brl(indicado.preco)}</p>
              <p className="text-sm opacity-90">no primeiro ano</p>
            </div>
            <div>
              <p className="text-sm opacity-90 mb-1">Renovação anual</p>
              <p className="text-3xl font-semibold tabular-nums" style={{ fontFamily: 'var(--font-heading)' }}>{brl(renovacao(indicado.preco))}</p>
              <p className="text-sm opacity-90">{renov}% do primeiro ano</p>
            </div>
            <p className="text-sm opacity-90">
              Calculado para {equipe} {equipe === 1 ? b.staff_label.toLowerCase() : label}, como está nesta demonstração. Se a sua
              equipe for maior, o plano muda.
            </p>
          </div>
        </div>

        <div className="rounded-2xl overflow-x-auto" style={{ border: '1px solid var(--color-border)' }}>
          <table className="w-full text-sm min-w-[420px]" style={{ backgroundColor: 'var(--color-surface)' }}>
            <thead>
              <tr style={{ color: 'var(--color-gray)' }}>
                <th className="text-left font-medium px-5 py-3">Plano</th>
                <th className="text-right font-medium px-5 py-3">1º ano</th>
                <th className="text-right font-medium px-5 py-3">Renovação anual</th>
              </tr>
            </thead>
            <tbody>
              {PLANOS.map((p) => (
                <tr key={p.equipe} style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text)', fontWeight: p === indicado ? 600 : 400 }}>
                  <td className="px-5 py-3">{p.equipe}{p === indicado && <span style={{ color: 'var(--color-primary)' }}> · indicado</span>}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{brl(p.preco)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{brl(renovacao(p.preco))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-3" style={{ color: 'var(--color-gray)' }}>
          A assinatura é anual. A partir do segundo ano, a renovação custa {renov}% do valor pago no primeiro ano. O endereço
          com o nome do seu negócio já está incluído.
        </p>

        <div className="rounded-2xl p-6 mt-6" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          <p className="font-semibold mb-4" style={{ color: 'var(--color-text)' }}>Incluso na assinatura</p>
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-2.5">
            {INCLUSO.map((i) => (
              <li key={i} className="flex gap-2 text-sm" style={{ color: 'var(--color-text)' }}>
                <Check />
                {i}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* Começar */}
      <Section kicker="Como começar" title="Do sim ao site no ar">
        <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ['Conversa', 'Você chama no WhatsApp ou marcamos uma conversa aí no seu espaço.'],
            ['Suas informações', 'Você manda os serviços, preços, horários e a equipe. Logo e fotos, se tiver.'],
            ['Ajustes', 'Montamos o site com tudo isso e você aprova antes de publicar.'],
            ['No ar', 'Liberamos o seu acesso ao painel e você começa a divulgar o link.'],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-2xl p-5" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
              <Num n={i + 1} />
              <p className="font-semibold mt-4 mb-1.5" style={{ color: 'var(--color-text)' }}>{t}</p>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--color-gray)' }}>{d}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Perguntas */}
      <Section kicker="Dúvidas" title="Perguntas comuns">
        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--color-border)' }}>
          {PERGUNTAS.map((q, i) => (
            <details key={q.p} className="group px-5 py-4" style={{ backgroundColor: 'var(--color-surface)', borderTop: i ? '1px solid var(--color-border)' : undefined }}>
              <summary className="flex items-center justify-between gap-4 cursor-pointer list-none font-semibold text-sm" style={{ color: 'var(--color-text)' }}>
                {q.p}
                <span className="text-lg leading-none transition-transform group-open:rotate-45" style={{ color: 'var(--color-primary)' }}>+</span>
              </summary>
              <p className="text-sm leading-relaxed mt-2" style={{ color: 'var(--color-gray)' }}>{q.r}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* Final */}
      <section className="max-w-5xl mx-auto px-5 pb-20">
        <div className="rounded-3xl px-6 py-12 md:py-14 text-center" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          <h2 className="text-3xl md:text-5xl mb-4" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
            Vamos colocar a {b.name} no ar?
          </h2>
          <p className="text-sm md:text-base max-w-xl mx-auto mb-8" style={{ color: 'var(--color-gray)' }}>
            Tire suas dúvidas pelo WhatsApp ou marque uma conversa. Sou de Brusque e posso ir até você.
          </p>
          <a href={contato} className="inline-block rounded-full px-7 py-4 text-sm font-semibold" style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
            Quero o site da {b.name}
          </a>
          <div className="max-w-md mx-auto mt-10">
            <QuemFazCartao cor="var(--color-text)" borda="var(--color-border)" fundo="var(--color-bg)" destaque="var(--color-primary)" />
          </div>
          <p className="text-xs mt-6" style={{ color: 'var(--color-gray)' }}>
            meunegocio.vip · agenda online para negócios de Brusque e região
          </p>
        </div>
      </section>
    </main>
  )
}

function Section({ kicker, title, children }: { kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section className="max-w-5xl mx-auto px-5 py-10 md:py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: 'var(--color-primary)' }}>{kicker}</p>
      <h2 className="text-3xl md:text-4xl mb-6 leading-tight" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>{title}</h2>
      {children}
    </section>
  )
}

function Num({ n }: { n: number }) {
  return (
    <span
      className="inline-flex w-8 h-8 rounded-full items-center justify-center text-sm font-bold"
      style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
    >
      {n}
    </span>
  )
}

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}
