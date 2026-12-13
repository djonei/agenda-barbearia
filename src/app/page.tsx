export default function Home() {
  return (
    <main className="min-h-dvh flex items-center justify-center px-6 text-center">
      <div className="max-w-md">
        <h1 className="text-5xl mb-3 tracking-wide" style={{ fontFamily: 'var(--font-heading)' }}>
          Agenda online
        </h1>
        <p className="text-sm" style={{ color: 'var(--color-gray)' }}>
          Agendamento online para barbearias, manicures e salões.
        </p>
      </div>
    </main>
  )
}
