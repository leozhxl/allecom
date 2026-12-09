-- ALL.ECOMM Smart Check-in: dispositivos vinculados, sessões persistentes, passkeys e QR dinâmico do terminal.
-- Tokens nunca são guardados em claro: apenas SHA-256. Escritas sensíveis passam pelo servidor (service_role).

-- Cadastro feito pelo próprio funcionário, aguardando aprovação administrativa
create table device_enrollments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies,
  employee_id uuid references employees,
  full_name text not null,
  cpf text not null,
  email text,
  job_title text,
  status text not null default 'pendente' check (status in ('pendente','aprovado','recusado','concluido')),
  pairing_hash text not null unique,           -- segredo guardado em cookie HttpOnly no aparelho que pediu
  user_agent text,
  decided_by uuid references users, decided_at timestamptz, decision_note text,
  created_at timestamptz not null default now()
);
create index on device_enrollments (company_id, status, created_at desc);

create table employee_devices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies,
  employee_id uuid not null references employees,
  label text not null,
  user_agent text,
  status text not null default 'ativo' check (status in ('ativo','revogado')),
  activated_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz, revoked_by uuid references users, revoke_reason text,
  enrollment_id uuid references device_enrollments
);
create index on employee_devices (employee_id, status);
create index on employee_devices (company_id, activated_at desc);

-- Convite/QR de ativação: uso único, 5 minutos
create table activation_tokens (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies,
  employee_id uuid not null references employees,
  enrollment_id uuid references device_enrollments,
  token_hash text not null unique,
  purpose text not null default 'ativacao' check (purpose in ('ativacao','troca')),
  created_by uuid references users,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_device_id uuid references employee_devices,
  attempts int not null default 0,
  created_at timestamptz not null default now()
);
create index on activation_tokens (employee_id, created_at desc);

-- Sessão persistente do aparelho (cookie HttpOnly com id.segredo; guardamos só o hash do segredo)
create table employee_sessions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references employee_devices,
  employee_id uuid not null references employees,
  token_hash text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz, revoke_reason text,
  rotated_to uuid references employee_sessions,
  ip text, user_agent text
);
create index on employee_sessions (device_id) where revoked_at is null;
create index on employee_sessions (employee_id);

-- Passkeys (WebAuthn): somente a chave PÚBLICA. Biometria nunca sai do aparelho.
create table passkey_credentials (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees,
  device_id uuid references employee_devices,
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_type text, backed_up boolean,
  created_at timestamptz not null default now(),
  last_used_at timestamptz, revoked_at timestamptz
);
create index on passkey_credentials (employee_id);

-- Tela /terminal ativada (tablet/TV). Cada aparelho tem a sua sessão revogável.
create table terminal_sessions (
  id uuid primary key default gen_random_uuid(),
  terminal_id uuid not null references terminals,
  token_hash text not null unique,
  user_agent text, ip text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create index on terminal_sessions (terminal_id);

-- QR dinâmico: renovado a cada 30s. Prova de presença, NUNCA credencial.
create table qr_challenges (
  id uuid primary key default gen_random_uuid(),
  terminal_session_id uuid not null references terminal_sessions,
  terminal_id uuid not null references terminals,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  scans int not null default 0
);
create index on qr_challenges (terminal_id, created_at desc);

create table security_audit_logs (
  id bigint generated always as identity primary key,
  company_id uuid references companies,
  employee_id uuid references employees,
  device_id uuid references employee_devices,
  terminal_id uuid references terminals,
  actor uuid references users,
  event text not null,
  ip text, user_agent text,
  data jsonb not null default '{}',
  at timestamptz not null default now()
);
create index on security_audit_logs (company_id, at desc);
create index on security_audit_logs (employee_id, at desc);
create trigger security_audit_immutable before update or delete on security_audit_logs for each row execute function forbid_change();

-- Marcações: vínculo opcional com aparelho/QR e inconsistências sinalizadas (nunca bloqueiam)
alter table time_records
  add column device_id uuid references employee_devices,
  add column qr_challenge_id uuid references qr_challenges,
  add column inconsistencies text[] not null default '{}',
  add column client_reported_at timestamptz;   -- apenas auditoria: o horário oficial é now() do banco
create index on time_records (company_id, recorded_at) where inconsistencies <> '{}';

-- register_punch v2: mesma regra/encadeamento; agora aceita aparelho, QR e sinaliza divergências
drop function register_punch(punch_type, punch_origin, uuid, uuid, uuid, double precision, double precision, double precision);
create function register_punch(p_punch punch_type, p_origin punch_origin, p_idem uuid, p_employee uuid default null, p_terminal uuid default null,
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
  if v_flag = 'fora_da_area' and p_terminal is null then v_inc := v_inc || 'localizacao'; end if;
  if p_client_at is not null and abs(extract(epoch from now() - p_client_at)) > 300 then v_inc := v_inc || 'relogio_dispositivo'; end if;

  -- Sequência: mesma regra do motor (intervalo > 6h inicia nova jornada)
  for r in select t.recorded_at from time_records t where t.employee_id = v_emp.id and t.recorded_at > now() - interval '30 hours' order by t.recorded_at desc loop
    exit when v_prev_at - r.recorded_at > interval '6 hours';
    v_count := v_count + 1; v_prev_at := r.recorded_at;
  end loop;
  if p_punch <> 'extra' and not (
       (v_count = 0 and p_punch = 'entrada')
    or (v_count % 2 = 1 and p_punch in ('inicio_intervalo','saida'))
    or (v_count > 0 and v_count % 2 = 0 and p_punch in ('fim_intervalo','entrada'))) then
    v_inc := v_inc || 'sequencia';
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
revoke all on function register_punch from public;
grant execute on function register_punch to authenticated, service_role;

-- Limpeza de desafios QR expirados que não comprovam nenhuma marcação
create or replace function purge_qr_challenges() returns int language sql security definer set search_path = public as $$
  with d as (delete from qr_challenges q where q.expires_at < now() - interval '2 days'
    and not exists (select 1 from time_records t where t.qr_challenge_id = q.id) returning 1)
  select count(*)::int from d
$$;
revoke all on function purge_qr_challenges from public, anon, authenticated;
grant execute on function purge_qr_challenges to service_role;

-- RLS: leitura para RH/superadmin da empresa e para o próprio funcionário; escrita apenas via servidor
alter table device_enrollments enable row level security;
alter table employee_devices enable row level security;
alter table activation_tokens enable row level security;
alter table employee_sessions enable row level security;
alter table passkey_credentials enable row level security;
alter table terminal_sessions enable row level security;
alter table qr_challenges enable row level security;
alter table security_audit_logs enable row level security;

create policy enr_admin on device_enrollments for select using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy dev_read on employee_devices for select using (company_id = my_company() and (my_role() in ('superadmin','rh') or employee_id = my_employee()));
create policy act_admin on activation_tokens for select using (company_id = my_company() and my_role() in ('superadmin','rh'));
create policy ses_read on employee_sessions for select using (exists (select 1 from employee_devices d where d.id = device_id and d.company_id = my_company()) and (my_role() in ('superadmin','rh') or employee_id = my_employee()));
create policy pk_read on passkey_credentials for select using (exists (select 1 from employees e where e.id = employee_id and e.company_id = my_company()) and (my_role() in ('superadmin','rh') or employee_id = my_employee()));
create policy tses_admin on terminal_sessions for select using (exists (select 1 from terminals t where t.id = terminal_id and t.company_id = my_company()) and my_role() in ('superadmin','rh'));
create policy sec_admin on security_audit_logs for select using (company_id = my_company() and (my_role() in ('superadmin','rh') or employee_id = my_employee()));
-- qr_challenges: sem política → somente service_role

revoke insert, update, delete on device_enrollments, employee_devices, activation_tokens, employee_sessions, passkey_credentials, terminal_sessions, qr_challenges, security_audit_logs from anon, authenticated;
revoke all on device_enrollments, employee_devices, activation_tokens, employee_sessions, passkey_credentials, terminal_sessions, qr_challenges, security_audit_logs from anon;
