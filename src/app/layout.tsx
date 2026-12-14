import type { Metadata, Viewport } from 'next'
import { Bebas_Neue, DM_Sans, Great_Vibes, Playfair_Display } from 'next/font/google'
import './globals.css'
import PWACapture from '@/components/pwa-capture'
import { Analytics } from '@vercel/analytics/next'

const bebasNeue = Bebas_Neue({
  weight: '400',
  variable: '--font-bebas',
  subsets: ['latin'],
  display: 'swap',
})

const playfair = Playfair_Display({
  variable: '--font-playfair',
  subsets: ['latin'],
  display: 'swap',
})

const greatVibes = Great_Vibes({
  weight: '400',
  variable: '--font-script',
  subsets: ['latin'],
  display: 'swap',
})

const dmSans = DM_Sans({
  variable: '--font-dm-sans',
  subsets: ['latin'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Agenda online',
  description: 'Agendamento online para barbearias, manicures e salões.',
  icons: {
    icon: [
      { url: '/marca/icone-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/marca/icone-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/marca/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className={`${bebasNeue.variable} ${dmSans.variable} ${playfair.variable} ${greatVibes.variable}`}>
      <body>
        <PWACapture />
        {children}
        <Analytics />
      </body>
    </html>
  )
}
