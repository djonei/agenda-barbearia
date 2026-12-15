/** Faixa ocupada da agenda (get_busy_ranges): início e fim já com o intervalo depois do atendimento */
export interface FaixaOcupada {
  start_time: string
  end_time: string
}

function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}

function hora(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

/**
 * Explica por que o horário não cabe na agenda do profissional, ou null se cabe.
 * Distingue o início já ocupado dos serviços que passam do próximo agendamento.
 */
export function conflitoDoHorario(
  inicio: string,
  duracao: number,
  intervalo: number,
  faixas: FaixaOcupada[],
  variosServicos: boolean,
): string | null {
  const ini = minutos(inicio)
  const fim = ini + duracao + intervalo
  const colidem = faixas
    .map((f) => ({ ini: minutos(f.start_time), fim: minutos(f.end_time) }))
    .filter((f) => f.ini < fim && f.fim > ini)
  if (colidem.length === 0) return null
  if (colidem.some((f) => f.ini <= ini)) return 'Esse horário já está ocupado. Escolha outro horário.'

  const proximo = Math.min(...colidem.map((f) => f.ini))
  const tempo = intervalo > 0 ? `${duracao} min, mais ${intervalo} min de intervalo,` : `${duracao} min`
  return variosServicos
    ? `Os serviços escolhidos levam ${tempo} e iriam até as ${hora(fim)}, mas às ${hora(proximo)} já tem outro agendamento. Escolha outro horário ou tire um serviço.`
    : `O serviço leva ${tempo} e iria até as ${hora(fim)}, mas às ${hora(proximo)} já tem outro agendamento. Escolha outro horário.`
}
