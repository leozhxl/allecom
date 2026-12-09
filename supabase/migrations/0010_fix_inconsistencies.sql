-- Correção: text[] || 'literal' era interpretado como array; usar array_append.
create or replace function register_punch(p_punch punch_type, p_origin punch_origin, p_idem uuid, p_employee uuid default null, p_terminal uuid default null,
  p_lat double precision default null, p_lng double precision default null, p_acc double precision default null,
  p_device uuid default null, p_challenge uuid default null, p_client_at timestamptz default null)
returns table (record_id uuid, nsr bigint, recorded_at timestamptz, receipt_hash text, duplicate boolean)
language plpgsql security definer set search_path = public, extensions as $$
declare v_emp employees; v_tz text; v_rec time_records; v_last time_records; v_prev text; v_hash text; v_flag text;
  v_inc text[] := '{}'; v_count int := 0; v_prev_at timestamptz := now(); r record;
begin
  -- Identificação explícita do funcionário só com validação prévia no servidor (terminal PIN ou sessão de aparelho)
  if p_employee is not null then
    if auth.role() <> 'service_role' then raise exception 'Identificação exige validação no servidor'; end if;
    select * into v_emp from employees where id = p_employee and active;
  elsif p_origin = 'terminal' then
    raise exception 'Origem terminal exige validação no servidor';
  else
    select * into v_emp from employees where user_id = auth.uid() and active;
  end if;
  if v_emp.id is null then raise exception 'Funcionário não encontrado ou inativo'; end if;
  if p_device is not null and not exists (select 1 from employee_devices d where d.id = p_device and d.employee_id = v_emp.id and d.status = 'ativo') then
    raise exception 'Dispositivo não autorizado';
  end if;

  -- Idempotência: a mesma chave devolve o registro já existente
  select * into v_rec from time_records t where t.employee_id = v_emp.id and t.idempotency_key = p_idem;
  if found then
    return query select v_rec.id, v_rec.nsr, v_rec.recorded_at, (select x.hash from time_receipts x where x.time_record_id = v_rec.id), true; return;
  end if;

  perform pg_advisory_xact_lock(hashtext('punch:' || v_emp.id::text));
  -- Toque duplo / reenvio com outra chave: mesma marcação em menos de 60s devolve a anterior
  select * into v_last from time_records t where t.employee_id = v_emp.id order by t.recorded_at desc limit 1;
  if v_last.id is not null and v_last.punch = p_punch and v_last.recorded_at > now() - interval '60 seconds' then
    return query select v_last.id, v_last.nsr, v_last.recorded_at, (select x.hash from time_receipts x where x.time_record_id = v_last.id), true; return;
  end if;

  select s.timezone into v_tz from company_settings s where s.company_id = v_emp.company_id;
  v_flag := case when p_lat is null then 'sem_gps'
    when v_emp.remote_allowed or v_emp.external_worker then 'ok'
    when exists (select 1 from authorized_locations l where l.company_id = v_emp.company_id and
      6371000 * 2 * asin(sqrt(power(sin(radians(p_lat - l.lat)/2),2) + cos(radians(l.lat))*cos(radians(p_lat))*power(sin(radians(p_lng - l.lng)/2),2))) <= l.radius_m) then 'ok'
    else 'fora_da_area' end;
  if v_flag = 'fora_da_area' and p_terminal is null then v_inc := array_append(v_inc, 'localizacao'); end if;
  if p_client_at is not null and abs(extract(epoch from now() - p_client_at)) > 300 then v_inc := array_append(v_inc, 'relogio_dispositivo'); end if;

  -- Sequência: mesma regra do motor (intervalo > 6h inicia nova jornada)
  for r in select t.recorded_at from time_records t where t.employee_id = v_emp.id and t.recorded_at > now() - interval '30 hours' order by t.recorded_at desc loop
    exit when v_prev_at - r.recorded_at > interval '6 hours';
    v_count := v_count + 1; v_prev_at := r.recorded_at;
  end loop;
  if p_punch <> 'extra' and not (
       (v_count = 0 and p_punch = 'entrada')
    or (v_count % 2 = 1 and p_punch in ('inicio_intervalo','saida'))
    or (v_count > 0 and v_count % 2 = 0 and p_punch in ('fim_intervalo','entrada'))) then
    v_inc := array_append(v_inc, 'sequencia');
  end if;

  insert into time_records (company_id, employee_id, timezone, punch, origin, terminal_id, lat, lng, accuracy_m, location_flag, idempotency_key, device_id, qr_challenge_id, inconsistencies, client_reported_at)
  values (v_emp.company_id, v_emp.id, coalesce(v_tz,'America/Sao_Paulo'), p_punch, p_origin, p_terminal, p_lat, p_lng, p_acc, v_flag, p_idem, p_device, p_challenge, v_inc, p_client_at)
  on conflict (employee_id, idempotency_key) do nothing returning * into v_rec;
  if v_rec.id is null then
    select * into v_rec from time_records t where t.employee_id = v_emp.id and t.idempotency_key = p_idem;
    return query select v_rec.id, v_rec.nsr, v_rec.recorded_at, (select x.hash from time_receipts x where x.time_record_id = v_rec.id), true; return;
  end if;

  -- Comprovante com encadeamento de hash (fórmula inalterada: verify_receipt_chain continua válido)
  perform pg_advisory_xact_lock(hashtext('receipt_chain'));
  select x.hash into v_prev from time_receipts x order by x.issued_at desc, x.id desc limit 1;
  v_hash := encode(digest(concat_ws('|', v_rec.nsr, v_rec.employee_id, v_rec.recorded_at, v_rec.punch, v_prev), 'sha256'), 'hex');
  insert into time_receipts (time_record_id, hash, prev_hash) values (v_rec.id, v_hash, v_prev);
  insert into audit_logs (company_id, actor, action, entity, entity_id, data) values (v_emp.company_id, auth.uid(), 'punch', 'time_records', v_rec.id::text,
    case when v_inc = '{}' then null else jsonb_build_object('inconsistencias', v_inc) end);
  return query select v_rec.id, v_rec.nsr, v_rec.recorded_at, v_hash, false;
end $$;
