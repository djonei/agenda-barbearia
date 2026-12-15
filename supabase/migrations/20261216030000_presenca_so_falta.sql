-- Todo agendamento que já passou conta como atendido; a equipe só marca a falta.
update public.appointments set presenca = null, presenca_em = null where presenca = 'atendido';
alter table public.appointments drop constraint appointments_presenca_check;
alter table public.appointments add constraint appointments_presenca_check check (presenca = 'faltou');
comment on column public.appointments.presenca is 'faltou = cliente não veio; vazio em horário passado e ativo = atendido';
