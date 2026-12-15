-- Link do cliente: informa o intervalo do serviço, para remarcar respeitando a folga entre atendimentos.

create or replace function public.agendamento_por_token(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'negocio', biz.slug,
    'negocio_nome', biz.name,
    'profissional', jsonb_build_object('id', b.id, 'nome', b.name, 'slug', b.slug),
    'servico', jsonb_build_object('id', s.id, 'nome', s.name, 'duracao', s.duration_minutes, 'preco', s.price, 'intervalo', s.intervalo_minutos),
    'data', a.date,
    'inicio', a.start_time,
    'fim', a.end_time,
    'status', a.status,
    'cancelado_por', a.cancelled_by,
    'cliente', coalesce(a.client_name, c.name),
    'pode_alterar', a.status = 'active'
      and a.date + a.start_time >= (now() at time zone 'America/Sao_Paulo') + make_interval(hours => biz.cancelar_ate_horas),
    'cancelar_ate_horas', biz.cancelar_ate_horas,
    'antecedencia_minutos', biz.antecedencia_minutos,
    'janela_dias', biz.janela_dias
  )
  from public.appointments a
  join public.barbers b on b.id = a.barber_id
  join public.businesses biz on biz.id = b.business_id
  left join public.services s on s.id = a.service_id
  left join public.clients c on c.id = a.client_id
  where a.token_cliente = p_token;
$function$;
