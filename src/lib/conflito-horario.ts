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

/** Turno do profissional (o mesmo recorte do site: manhã e tarde, ou o dia inteiro quando não há turnos) */
export interface ExpedienteDoDia {
  active: boolean
  start_time: string
  end_time: string
  morning_active: boolean
  morning_start: string
  morning_end: string
  afternoon_active: boolean
  afternoon_start: string
  afternoon_end: string
}

export interface AusenciaDoDia {
  start_time: string
  end_time: string
  all_day: boolean
}

/**
 * Pelo painel a equipe pode marcar fora do expediente (almoço, hora extra), mas vê o alerta e confirma em
 * "Agendar mesmo assim". Mesma regra do site (private.validar_horario_cliente): o atendimento inteiro cabe num
 * turno e não pega ausência. Devolve o texto do alerta, ou null se cabe.
 */
export function alertaDeExpediente(
  inicio: string,
  duracao: number,
  expediente: ExpedienteDoDia | null | undefined,
  ausencias: AusenciaDoDia[],
  nome: string,
  variosServicos: boolean,
): string | null {
  const ini = minutos(inicio)
  const fim = ini + duracao
  const turnos: [number, number][] = []
  if (expediente?.active) {
    if (expediente.morning_active) turnos.push([minutos(expediente.morning_start), minutos(expediente.morning_end)])
    if (expediente.afternoon_active) turnos.push([minutos(expediente.afternoon_start), minutos(expediente.afternoon_end)])
    if (!expediente.morning_active && !expediente.afternoon_active) {
      turnos.push([minutos(expediente.start_time), minutos(expediente.end_time)])
    }
  }
  if (turnos.length === 0) return `Fora do horário de ${nome}: não atende neste dia.`
  if (!turnos.some(([a, b]) => ini >= a && fim <= b)) {
    const turno = turnos.find(([a, b]) => ini >= a && ini < b)
    if (turno) {
      const com = variosServicos ? 'com esses serviços' : 'com esse serviço'
      return `Não cabe no horário de ${nome}: ${com}, termina às ${hora(fim)} e o expediente vai até as ${hora(turno[1])}.`
    }
    const faixas = turnos.map(([a, b]) => `das ${hora(a)} às ${hora(b)}`).join(' e ')
    return `Fora do horário de ${nome}: neste dia, atende ${faixas}.`
  }
  if (ausencias.some((b) => b.all_day || (minutos(b.start_time) < fim && minutos(b.end_time) > ini))) {
    return `${nome} tem uma ausência nesse horário.`
  }
  return null
}
